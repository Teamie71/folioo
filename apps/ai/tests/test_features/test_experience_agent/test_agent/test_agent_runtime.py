"""프로그램 설명: 메인 에이전트 전체 실행·checkpoint·요청 종료 회귀 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 맵을 확인하지 않은 답을 다시 확인하는지 검증 추가 [FO-256] |
"""

import asyncio
import json
import os
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.runnables import Runnable

from features.experience_agent.agent.context import ActiveWork, CurrentActivity
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState, EditCallReceipt, SourceEvidence
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.integrations.map.map_reader import ExecutionCheck
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.turns import TurnInput
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolResult
from features.experience_agent.tools.experience_organize.planning.planner import TOO_LONG_REASON
from tests.test_features.test_experience_agent.fake_intent import FakeIntent


@pytest.fixture(autouse=True)
def clear_execution_env(monkeypatch):
    """개인 실행 예산 설정이 자동 테스트의 기본값에 섞이지 않도록 분리한다."""
    for name in tuple(os.environ):
        if name.startswith("EXPMAP_AGENT_"):
            monkeypatch.delenv(name)


class ScriptedModel(Runnable):
    """실제 API 대신 준비한 응답만 반환하는 모델 대역."""

    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []
        self.schemas = []
        self.binding = {}

    def bind(self, **kwargs):
        self.binding = kwargs
        return self

    def bind_tools(self, tools, **kwargs):
        self.schemas, self.binding = tools, kwargs
        return self

    def invoke(self, input, config=None, **kwargs):
        raise AssertionError("동기 모델 호출 금지")

    async def ainvoke(self, input, config=None, **kwargs):
        self.calls.append(input)
        assert self.responses, "준비되지 않은 추가 모델 호출"
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        if callable(response):
            return await response()
        return response


class MemoryMapReader:
    """현재 활동과 버전만 제공하는 외부 맵 DB 대역."""

    def __init__(self, user_id):
        self.checks = 0
        self.activity = CurrentActivity(
            user_id=user_id, activity_id="200", name="인턴", activity_version=7, map_version=42
        )

    async def get_activity_snapshot(self, user_id, activity_id):
        assert (user_id, activity_id) == (self.activity.user_id, self.activity.activity_id)
        return CurrentActivitySnapshot(self.activity, ())

    async def get_current_activity(self, user_id, activity_id):
        assert (user_id, activity_id) == (self.activity.user_id, self.activity.activity_id)
        return self.activity

    async def check_execution(
        self, requests, *, user_id, session_id, request_id, owner_token, activity_id
    ):
        """세션·실행권은 테스트 DB에서, 활동 버전은 이 대역에서 읽는다."""
        self.checks += 1
        session = await ExperienceRepository(requests._pool).sessions.get_session(
            user_id, session_id
        )
        renewed, cancelled = await requests.renew_request_lease(
            user_id, request_id, str(owner_token)
        )
        return ExecutionCheck(
            session_activity_id=session.block_id if session else None,
            renewed=renewed,
            cancelled=cancelled,
            activity_version=self.activity.activity_version,
        )


async def new_turn(repo, user_id, text="이 서비스는 어떻게 사용해?"):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    return TurnInput(
        user_id=user_id,
        session_id=session.session_id,
        activity_id="200",
        request_id=uuid4(),
        user_message=text,
    )


@pytest.mark.asyncio
async def test_direct_answer_saves_same_row_and_replay_never_calls_model(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id)
    pending_ids = []

    async def answer():
        pending = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        pending_ids.append(pending.id)
        return AIMessage(content="경험을 입력하면 정리할 수 있어요.")

    model = ScriptedModel([answer])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(repo, MemoryMapReader(user_id), saver, model=model)
        completed = await runtime.run(turn)
        assert completed.status == "completed"
        assert completed.message.id == pending_ids[0]
        assert completed.message.user_message == turn.user_message
        assert completed.message.ai_responses == ["경험을 입력하면 정리할 수 있어요."]
        assert completed.state.phase == "finished" and completed.state.model_calls == 1
        assert completed.request.base_activity_version == 7
        assert completed.request.base_map_version == 42
        assert completed.request.committed_activity_version is None
        assert completed.message.can_revert is False
        assert model.schemas == []
        assert model.binding["max_tokens"] == 4096
        replay = await runtime.run(turn)
        assert replay.status == "replay" and replay.message.id == completed.message.id
        assert len(model.calls) == 1
        snapshot = await runtime.graph.aget_state(
            {
                "configurable": {
                    "thread_id": f"experience-agent:v1:{user_id}:200:{turn.session_id}:{turn.request_id}"
                }
            }
        )
        assert "owner_token" not in json.dumps(snapshot.values, ensure_ascii=False)


@pytest.mark.asyncio
async def test_tools_return_sources_and_agent_answers_with_previous_turn(open_saver, repo, user_id):
    first = await new_turn(repo, user_id, "처리 시간을 30% 줄였어")
    second = await new_turn(repo, user_id, "전에 말한 성과가 맵에 있는지 확인해줘")
    model = ScriptedModel(
        [
            AIMessage(content="어디에 추가할까요?"),
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "call_1",
                        "name": "experience_lookup",
                        "args": {"action": "read_activity", "activity_id": "200"},
                    }
                ],
            ),
            AIMessage(content="처리 시간 30% 단축은 아직 맵에 없어요."),
        ]
    )
    contexts = []

    async def lookup(arguments, context):
        contexts.append(context)
        return ToolResult(data={"blocks": []})

    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"experience_lookup": lookup}),
        )
        assert (await runtime.run(first)).status == "completed"
        result = await runtime.run(second)
        assert result.status == "completed"
        assert result.state.model_calls == 2 and result.state.tool_calls == 1
        assert contexts[0].request.user_id == user_id
        assert contexts[0].tool_call_id == "call_1"
        assert any("처리 시간을 30% 줄였어" in str(message.content) for message in model.calls[1])
        assert sum("현재 사용자 요청" in str(message.content) for message in model.calls[2]) == 1
        assert any(
            isinstance(message, ToolMessage) and message.tool_call_id == "call_1"
            for message in model.calls[2]
        )


@pytest.mark.asyncio
async def test_multiple_tool_results_are_checkpointed_one_by_one(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "보고서 두 개를 확인해줘")
    calls = []

    async def lookup(arguments, context):
        calls.append(context.tool_call_id)
        return ToolResult(data={"files": []})

    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {"id": "a", "name": "file_lookup", "args": {"action": "search", "query": "A"}},
                    {"id": "b", "name": "file_lookup", "args": {"action": "search", "query": "B"}},
                ],
            ),
            AIMessage(content="확인했어요."),
        ]
    )
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": lookup}),
        )
        original_graph = runtime.graph

        class InterruptedGraph:
            def __getattr__(self, name):
                return getattr(original_graph, name)

            async def ainvoke(self, *args, **kwargs):
                kwargs["interrupt_after"] = ["tools"]
                await original_graph.ainvoke(*args, **kwargs)
                raise asyncio.CancelledError()

        runtime.graph = InterruptedGraph()
        with pytest.raises(asyncio.CancelledError):
            await runtime.run(turn)
    assert calls == ["a"]
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    assert row.status == "running"
    async with open_saver() as (_, saver):
        restored = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": lookup}),
        )
        result = await restored.resume(turn, owner_token=UUID(row.owner_token))
        assert result.status == "completed"
        assert calls == ["a", "b"]
        assert result.state.tool_calls == 2


@pytest.mark.asyncio
async def test_invalid_tool_input_returns_error_without_invoking_handler(open_saver, repo, user_id):
    calls = []

    async def handler(args, context):
        calls.append(args)
        return ToolResult()

    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "bad",
                        "name": "file_lookup",
                        "args": {"action": "search", "user_id": "999"},
                    }
                ],
            ),
            AIMessage(content="요청을 확인할게요."),
        ]
    )
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": handler}),
        ).run(await new_turn(repo, user_id))
    assert result.status == "completed" and calls == []
    assert "invalid_tool_input" in str(model.calls[1][-1].content)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "case", ["cancel", "activity_change", "other_activity", "model_error", "empty"]
)
async def test_late_or_invalid_model_result_is_not_saved_as_success(
    open_saver, repo, user_id, case
):
    turn = await new_turn(repo, user_id)
    maps = MemoryMapReader(user_id)

    async def respond():
        if case == "cancel":
            await repo.requests.request_cancellation(user_id, str(turn.request_id))
        if case == "activity_change":
            maps.activity = maps.activity.model_copy(
                update={"activity_version": 8, "map_version": 43}
            )
        if case == "other_activity":
            maps.activity = maps.activity.model_copy(update={"map_version": 43})
        if case == "model_error":
            raise RuntimeError("비밀 API 값이 포함된 내부 오류")
        return AIMessage(content="" if case == "empty" else "완료")

    async with open_saver() as (_, saver):
        result = await AgentRuntime(repo, maps, saver, model=ScriptedModel([respond])).run(turn)
    assert result.status == ("completed" if case == "other_activity" else "failed")
    if case != "other_activity":
        assert result.message.status == "failed"
        assert "비밀 API 값" not in str(result.message.ai_responses)
    if case == "cancel":
        assert result.request.error["code"] == "cancelled"


@pytest.mark.asyncio
async def test_context_budget_still_stops_oversized_model_input(open_saver, repo, user_id):
    async def handler(args, context):
        # 기본 입력 한도(128,000)보다 큰 결과. 도구가 한도를 확인하지 않아도 실행 계층이 막는다.
        return ToolResult(data={"text": "가" * 60000})

    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "a", "name": "file_lookup", "args": {"action": "search"}}],
            ),
            AIMessage(content="완료"),
        ]
    )
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": handler}),
        ).run(await new_turn(repo, user_id))
    assert result.status == "failed" and result.code == "context_budget_exceeded"
    assert result.request.committed_version is None


@pytest.mark.asyncio
async def test_draft_is_not_mistaken_for_actual_commit(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "처리 시간 단축 성과를 정리해줘")

    async def organize(args, context):
        return ToolResult(
            data={"status": "planned"},
            draft=DraftState(
                version=1, items=({"item_id": "it_1", "action": "add", "text": "처리 시간 단축"},)
            ),
        )

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "plan",
                    "name": "experience_organize",
                    "args": {"instruction": "정리", "source_refs": [f"message:{message.id}"]},
                }
            ],
        )

    model = ScriptedModel([choose, AIMessage(content="반영 완료")])
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"experience_organize": organize}),
        ).run(turn)
    assert result.status == "failed" and result.code == "commit_not_connected"
    assert result.message.ai_responses != ["반영 완료"]


@pytest.mark.asyncio
async def test_other_tool_cannot_drop_block_edit_receipts(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "활동 이름을 인턴으로 바꿔줘")

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "edit",
                    "name": "block_edit",
                    "args": {
                        "action": "rename_activity",
                        "target_id": "200",
                        "content": "인턴",
                        "explicit_request": {
                            "message_id": str(message.id),
                            "quote": turn.user_message,
                        },
                    },
                },
                {
                    "id": "organize",
                    "name": "experience_organize",
                    "args": {
                        "instruction": "정리",
                        "source_refs": [f"message:{message.id}"],
                    },
                },
            ],
        )

    async def edit(args, context):
        return ToolResult(
            draft=DraftState(
                version=1,
                items=({"item_id": "it1", "action": "update"},),
                edit_call_receipts=(EditCallReceipt(item_id="it1", fingerprint="a" * 64),),
            )
        )

    async def organize(args, context):
        return ToolResult(draft=DraftState(version=2, items=context.draft.items))

    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([choose]),
            tools=ToolRegistry({"block_edit": edit, "experience_organize": organize}),
        ).run(turn)
    assert result.status == "failed" and result.code == "draft_call_history_conflict"
    assert result.request.committed_version is None


@pytest.mark.asyncio
async def test_selection_wait_preserves_state_and_skips_remaining_batch(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "경험을 정리해줘")
    called = []

    async def organize(args, context):
        called.append(context.tool_call_id)
        work = ActiveWork(
            user_id=user_id,
            session_id=turn.session_id,
            activity_id="200",
            request_id=turn.request_id,
            activity_version=7,
            kind="selection",
            status="active",
            expires_at=datetime.now(UTC) + timedelta(seconds=30),
            payload={"candidates": ["경험A", "경험B"]},
        )
        return ToolResult(
            data={"question": "어떤 경험을 정리할까요?"}, active_work=(work,), requires_input=True
        )

    async def read(args, context):
        called.append("unexpected")
        return ToolResult()

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "selection",
                    "name": "experience_organize",
                    "args": {"instruction": "정리", "source_refs": [f"message:{message.id}"]},
                },
                {"id": "later", "name": "file_lookup", "args": {"action": "search"}},
            ],
        )

    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([choose]),
            tools=ToolRegistry({"experience_organize": organize, "file_lookup": read}),
        )
        result = await runtime.run(turn)
        assert result.status == "awaiting_input"
        assert called == ["selection"]
        assert result.state.phase == "awaiting_input"
        assert "awaiting_input" in result.state.tool_messages[-1]["data"]["content"]
        row = await repo.requests.get_request(user_id, str(turn.request_id))
        waiting = await runtime.resume(turn, owner_token=UUID(row.owner_token))
        assert waiting.status == "awaiting_input"


def test_graph_exposes_visualizable_flow():
    from langgraph.checkpoint.memory import InMemorySaver

    from features.experience_agent.agent.graph import build_agent_graph

    mermaid = build_agent_graph(InMemorySaver()).get_graph().draw_mermaid()
    assert "agent" in mermaid and "tools" in mermaid and "finalize" in mermaid


@pytest.mark.asyncio
async def test_more_than_eight_model_and_twelve_tool_calls_are_allowed(open_saver, repo, user_id):
    """긴 조회는 기존 8/12회와 그래프 기본 step 수를 넘어도 끝날 때까지 이어간다."""
    calls = []

    async def read(args, context):
        calls.append(context.tool_call_id)
        return ToolResult(data={"page": len(calls)})

    responses = [
        AIMessage(
            content="",
            tool_calls=[{"id": f"page_{i}", "name": "file_lookup", "args": {"action": "search"}}],
        )
        for i in range(13)
    ]
    responses.append(AIMessage(content="전체 확인 완료"))
    model = ScriptedModel(responses)
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": read}),
        ).run(await new_turn(repo, user_id))
    assert result.status == "completed"
    assert len(model.calls) == 14 and len(calls) == 13
    assert result.state.model_calls == 14 and result.state.tool_calls == 13


@pytest.mark.asyncio
async def test_short_lease_is_renewed_while_model_waits(open_saver, clean_db, user_id):
    """짧게 설정된 실행권도 모델 응답 대기 중 유효 기한 전에 갱신한다."""
    repository = ExperienceRepository(clean_db, lease_seconds=1)
    turn = await new_turn(repository, user_id)

    async def slow():
        await asyncio.sleep(1.2)
        return AIMessage(content="응답")

    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repository, MemoryMapReader(user_id), saver, model=ScriptedModel([slow])
        ).run(turn)
    assert result.status == "completed"


@pytest.mark.asyncio
async def test_restored_model_attempt_is_counted_without_rejecting_resume(
    open_saver, repo, user_id
):
    """호출 직전 중단된 작업을 횟수 상한 없이 이어가되 재호출 시도는 기록한다."""
    turn = await new_turn(repo, user_id)
    model = ScriptedModel([AIMessage(content="응답")])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(repo, MemoryMapReader(user_id), saver, model=model)
        original = runtime.graph

        class Paused:
            def __getattr__(self, name):
                return getattr(original, name)

            async def ainvoke(self, *args, **kwargs):
                kwargs["interrupt_after"] = ["reserve_model"]
                await original.ainvoke(*args, **kwargs)
                raise asyncio.CancelledError()

        runtime.graph = Paused()
        with pytest.raises(asyncio.CancelledError):
            await runtime.run(turn)
        runtime.graph = original
        row = await repo.requests.get_request(user_id, str(turn.request_id))
        result = await runtime.resume(turn, owner_token=UUID(row.owner_token))
        assert result.status == "completed"
        assert result.state.model_calls == 2
        assert len(model.calls) == 1


@pytest.mark.asyncio
async def test_tool_sources_reach_next_model_input(open_saver, repo, user_id):
    async def read(args, context):
        return ToolResult(
            data={"pages": [3]},
            sources=(
                SourceEvidence(
                    source_id="file:page3",
                    kind="file",
                    text="처리 시간 30% 단축",
                    location={"page": 3},
                ),
            ),
        )

    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "read", "name": "file_lookup", "args": {"action": "search"}}],
            ),
            AIMessage(content="3페이지에 처리 시간 30% 단축이 있어요."),
        ]
    )
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": read}),
        ).run(await new_turn(repo, user_id))
    assert result.status == "completed"
    assert result.state.sources[-1].source_id == "file:page3"
    assert "처리 시간 30% 단축" in str(model.calls[-1][-1].content)


@pytest.mark.asyncio
async def test_waiting_request_has_no_overall_deadline(open_saver, repo, user_id, clean_db):
    turn = await new_turn(repo, user_id)

    async def read(args, context):
        work = ActiveWork(
            user_id=user_id,
            session_id=turn.session_id,
            activity_id="200",
            request_id=turn.request_id,
            activity_version=7,
            kind="question",
            status="active",
            expires_at=datetime.now(UTC) + timedelta(seconds=60),
            payload={"question": "어떤 파일인가요?"},
        )
        return ToolResult(data={}, active_work=(work,), requires_input=True)

    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "read", "name": "file_lookup", "args": {"action": "search"}}],
            )
        ]
    )
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": read}),
        )
        result = await runtime.run(turn)
        assert result.status == "awaiting_input"
        assert "deadline_at" not in result.state.checkpoint_values()
        await clean_db.execute(
            "UPDATE ai_experience_request SET created_at=clock_timestamp()-interval '4 minutes' WHERE user_id=$1",
            int(user_id),
        )
        row = await repo.requests.get_request(user_id, str(turn.request_id))
        expired = await runtime.resume(turn, owner_token=UUID(row.owner_token))
        assert expired.status == "awaiting_input"
        assert len(model.calls) == 1


@pytest.mark.asyncio
async def test_concurrent_resends_only_execute_one_model(open_saver, repo, user_id, clean_db):
    """동일 요청을 동시에 보내도 실행기는 하나만 시작하고 원문도 한 행이다."""
    turn = await new_turn(repo, user_id)
    model = ScriptedModel([AIMessage(content="한 번만 답변")])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(repo, MemoryMapReader(user_id), saver, model=model)
        results = await asyncio.gather(*(runtime.run(turn) for _ in range(5)))
    assert sum(item.status == "completed" for item in results) == 1
    assert all(item.status in ("completed", "running", "replay") for item in results)
    assert len(model.calls) == 1
    assert (
        await clean_db.fetchval(
            "SELECT count(*) FROM ai_experience_message WHERE user_id=$1", int(user_id)
        )
        == 1
    )


@pytest.mark.asyncio
async def test_cancellation_stops_waiting_model_without_answer(open_saver, clean_db, user_id):
    """lease 갱신으로 취소를 감지하면 아직 응답하지 않은 모델 작업도 정리한다."""
    repository = ExperienceRepository(clean_db, lease_seconds=1)
    turn = await new_turn(repository, user_id)
    stopped = asyncio.Event()

    async def pending():
        await repository.requests.request_cancellation(user_id, str(turn.request_id))
        try:
            await asyncio.Event().wait()
        finally:
            stopped.set()

    async with open_saver() as (_, saver):
        result = await asyncio.wait_for(
            AgentRuntime(
                repository, MemoryMapReader(user_id), saver, model=ScriptedModel([pending])
            ).run(turn),
            timeout=3,
        )
    assert result.status == "failed" and result.request.error["code"] == "cancelled"
    assert stopped.is_set()


@pytest.mark.asyncio
async def test_unavailable_tool_never_executes_fake_success(open_saver, repo, user_id):
    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "missing", "name": "file_lookup", "args": {"action": "search"}}],
            ),
            AIMessage(content="파일 조회는 아직 사용할 수 없어요."),
        ]
    )
    async with open_saver() as (_, saver):
        result = await AgentRuntime(repo, MemoryMapReader(user_id), saver, model=model).run(
            await new_turn(repo, user_id)
        )
    assert result.status == "completed" and model.schemas == []
    assert "tool_unavailable" in model.calls[1][-1].content
    assert "아직 사용할 수 없어요" in result.message.ai_responses[0]


@pytest.mark.asyncio
async def test_activity_deletion_during_model_does_not_recreate_records(
    open_saver, repo, user_id, clean_db
):
    turn = await new_turn(repo, user_id)

    async def delete_activity():
        await clean_db.execute("DELETE FROM ai_experience_message WHERE user_id=$1", int(user_id))
        await clean_db.execute("DELETE FROM ai_experience_request WHERE user_id=$1", int(user_id))
        await clean_db.execute("DELETE FROM ai_experience_session WHERE user_id=$1", int(user_id))
        return AIMessage(content="뒤늦은 완료")

    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([delete_activity])
        ).run(turn)
    assert result.status == "blocked"
    assert await repo.requests.get_request(user_id, str(turn.request_id)) is None
    assert (
        await clean_db.fetchval(
            "SELECT count(*) FROM ai_experience_message WHERE user_id=$1", int(user_id)
        )
        == 0
    )


@pytest.mark.asyncio
async def test_resume_commit_boundary_returns_without_repeating_action(open_saver, repo, user_id):
    from features.experience_agent.agent.checkpoint import checkpoint_config
    from features.experience_agent.agent.state import create_initial_state
    from features.experience_agent.integrations.contracts import CommitRequest

    turn = await new_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    maps = MemoryMapReader(user_id)
    await repo.requests.set_base_versions(
        user_id,
        str(turn.request_id),
        owner_token=started.request.owner_token,
        map_version=42,
        activity_version=7,
    )
    state = create_initial_state(turn, message_id=started.message.id, activity=maps.activity)
    commit = CommitRequest(
        user_id=user_id,
        request_id=turn.request_id,
        activity_id="200",
        base_activity_version=7,
        base_map_version=42,
        items=[{"item_id": "it_1", "action": "update", "target_id": "300", "content": "성과"}],
    )
    values = {
        **state.checkpoint_values(),
        "phase": "commit_pending",
        "commit_request": commit.model_dump(mode="json"),
    }
    model = ScriptedModel([])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(repo, maps, saver, model=model)
        await runtime.graph.aupdate_state(
            checkpoint_config(state.request), values, as_node="reserve_model"
        )
        result = await runtime.resume(turn, owner_token=UUID(started.request.owner_token))
    assert result.status == "blocked" and result.code == "commit_check_required"
    assert model.calls == []
    assert (await repo.requests.get_request(user_id, str(turn.request_id))).status == "running"


@pytest.mark.asyncio
async def test_same_owner_cannot_start_two_resume_executions(open_saver, repo, user_id):
    """같은 유효 실행 키로 동시 복구를 요청해도 모델·최종 답변은 한 번만 실행한다."""
    turn = await new_turn(repo, user_id)
    model = ScriptedModel([AIMessage(content="복구 답변")])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(repo, MemoryMapReader(user_id), saver, model=model)
        original = runtime.graph

        class Paused:
            def __getattr__(self, name):
                return getattr(original, name)

            async def ainvoke(self, *args, **kwargs):
                kwargs["interrupt_after"] = ["reserve_model"]
                await original.ainvoke(*args, **kwargs)
                raise asyncio.CancelledError()

        runtime.graph = Paused()
        with pytest.raises(asyncio.CancelledError):
            await runtime.run(turn)
        runtime.graph = original
        row = await repo.requests.get_request(user_id, str(turn.request_id))
        old_owner = UUID(row.owner_token)
        results = await asyncio.gather(
            *(runtime.resume(turn, owner_token=old_owner) for _ in range(2))
        )
    assert sum(item.status == "completed" for item in results) == 1
    assert all(item.status in ("completed", "blocked", "replay") for item in results)
    assert len(model.calls) == 1


@pytest.mark.asyncio
async def test_resume_claim_rejects_cancelled_expired_or_old_owner(repo, user_id, clean_db):
    turn = await new_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    old = started.request.owner_token
    claimed = await repo.requests.claim_resume(user_id, str(turn.request_id), owner_token=old)
    assert claimed.owner_token != old
    assert await repo.requests.claim_resume(user_id, str(turn.request_id), owner_token=old) is None
    await repo.requests.request_cancellation(user_id, str(turn.request_id))
    assert (
        await repo.requests.claim_resume(
            user_id, str(turn.request_id), owner_token=claimed.owner_token
        )
        is None
    )
    await clean_db.execute(
        "UPDATE ai_experience_request SET cancel_requested=false,lease_expires_at=clock_timestamp()-interval '1 second' WHERE user_id=$1",
        int(user_id),
    )
    assert (
        await repo.requests.claim_resume(
            user_id, str(turn.request_id), owner_token=claimed.owner_token
        )
        is None
    )


@pytest.mark.asyncio
async def test_cancel_after_last_guard_closes_request(open_saver, repo, user_id, monkeypatch):
    """완료 직전에 취소되면 실행권을 확인하고 취소 상태로 끝낸다."""
    turn = await new_turn(repo, user_id)
    original = repo.turns.complete_turn

    async def cancel_before_complete(*args, **kwargs):
        await repo.requests.request_cancellation(user_id, str(turn.request_id))
        return await original(*args, **kwargs)

    monkeypatch.setattr(repo.turns, "complete_turn", cancel_before_complete)
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([AIMessage(content="답변")])
        ).run(turn)
    assert result.status == "failed" and result.code == "cancelled"
    assert result.request.error["code"] == "cancelled" and result.request.owner_token is None


@pytest.mark.asyncio
async def test_failure_result_uses_persisted_cancellation_code(
    open_saver, repo, user_id, monkeypatch
):
    """실패 저장 직전 취소되면 실제 저장한 취소 원인을 반환한다."""
    turn = await new_turn(repo, user_id)
    original = repo.turns.fail_turn

    async def cancel_before_failure(*args, **kwargs):
        await repo.requests.request_cancellation(user_id, str(turn.request_id))
        return await original(*args, **kwargs)

    monkeypatch.setattr(repo.turns, "fail_turn", cancel_before_failure)
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([RuntimeError("오류")])
        ).run(turn)
    assert result.status == "failed"
    assert result.code == result.request.error["code"] == "cancelled"


@pytest.mark.asyncio
async def test_cancel_callback_accepts_future_and_reports_sync_error(caplog):
    """Future 반환과 콜백의 동기 오류가 원래 취소를 덮지 않는다."""
    done = asyncio.get_running_loop().create_future()
    done.set_result(None)
    await AgentRuntime._cleanup_cancelled(lambda turn, owner: done, None, uuid4())

    def bad_callback(turn, owner):
        raise ValueError("callback failure")

    await AgentRuntime._cleanup_cancelled(bad_callback, None, uuid4())
    assert "중단된 요청을 정리하지 못했습니다" in caplog.text


@pytest.mark.asyncio
async def test_renewer_parent_cancellation_is_not_swallowed():
    """lease 갱신 작업 종료를 기다리는 부모 취소를 다시 전파한다."""
    from features.experience_agent.storage.requests import LeaseRenewer

    child_stopping = asyncio.Event()
    finish_child = asyncio.Event()
    renewer = LeaseRenewer(None, "1", str(uuid4()), owner_token=str(uuid4()))

    async def child():
        try:
            await asyncio.Event().wait()
        finally:
            child_stopping.set()
            await finish_child.wait()

    renewer._task = asyncio.create_task(child())
    await asyncio.sleep(0)
    parent = asyncio.create_task(renewer.__aexit__(None, None, None))
    await asyncio.wait_for(child_stopping.wait(), 5)
    parent.cancel()
    with pytest.raises(asyncio.CancelledError):
        await parent
    finish_child.set()


@pytest.mark.asyncio
async def test_waiting_selection_expires_before_return(open_saver, repo, user_id, monkeypatch):
    """대기 반환 전 만료된 선택을 활성 대기로 반환하지 않는다."""
    import features.experience_agent.agent.runtime as runtime_module

    turn = await new_turn(repo, user_id)
    current_time = datetime.now(UTC)
    created = False

    class Clock:
        @staticmethod
        def now(tz):
            return current_time

    async def organize(args, context):
        nonlocal created
        created = True
        work = ActiveWork(
            user_id=user_id,
            session_id=turn.session_id,
            activity_id="200",
            request_id=turn.request_id,
            activity_version=7,
            kind="selection",
            status="active",
            expires_at=current_time + timedelta(seconds=1),
            payload={"candidates": ["A", "B"]},
        )
        return ToolResult(data={}, active_work=(work,), requires_input=True)

    original_get_message = repo.messages.get_message

    async def delayed_message(*args, **kwargs):
        nonlocal current_time
        row = await original_get_message(*args, **kwargs)
        if created:
            current_time += timedelta(seconds=2)
        return row

    async def choose():
        message = await original_get_message(user_id, str(turn.session_id), str(turn.request_id))
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "select",
                    "name": "experience_organize",
                    "args": {"instruction": "정리", "source_refs": [f"message:{message.id}"]},
                }
            ],
        )

    monkeypatch.setattr(runtime_module, "datetime", Clock)
    monkeypatch.setattr(repo.messages, "get_message", delayed_message)
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([choose]),
            tools=ToolRegistry({"experience_organize": organize}),
        ).run(turn)
    assert result.status == "failed" and result.code == "invalid_wait_state"


@pytest.mark.asyncio
async def test_finalization_rejection_does_not_close_replaced_owner(
    open_saver, repo, user_id, monkeypatch
):
    """완료 직전 실행권이 교체되면 취소 정리가 다른 소유자를 종료하지 않는다."""
    turn = await new_turn(repo, user_id)
    new_owner = uuid4()
    original = repo.turns.complete_turn

    async def replace_before_complete(*args, **kwargs):
        await repo.requests._pool.execute(
            "UPDATE ai_experience_request SET owner_token=$3,cancel_requested=true "
            "WHERE user_id=$1 AND request_id=$2",
            int(user_id),
            turn.request_id,
            new_owner,
        )
        return await original(*args, **kwargs)

    monkeypatch.setattr(repo.turns, "complete_turn", replace_before_complete)
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([AIMessage(content="답변")])
        ).run(turn)
    request = await repo.requests.get_request(user_id, str(turn.request_id))
    assert result.status == "blocked" and result.code == "finalization_rejected"
    assert request.status == "running" and request.owner_token == str(new_owner)


def _edit_tools():
    async def lookup(arguments, context):
        return ToolResult(data={"blocks": []})

    async def edit(arguments, context):
        raise AssertionError("이 검증에서는 수정하지 않는다")

    return ToolRegistry(
        {"experience_lookup": lookup, "map_change_lookup": lookup, "block_edit": edit}
    )


def _lookup_call(name="experience_lookup", **args):
    return AIMessage(content="", tool_calls=[{"id": "call_1", "name": name, "args": args}])


async def _run_after_first_turn(open_saver, repo, user_id, intent, answers):
    """최근 대화가 하나 있는 상태에서 다음 요청을 실행한다."""
    first = await new_turn(repo, user_id, "회의 공유 문장 삭제해줘")
    turn = await new_turn(repo, user_id, "Delete the meeting sentence")
    model = ScriptedModel([AIMessage(content="삭제했습니다."), *answers])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=_edit_tools(),
            intent=intent,
        )
        await runtime.run(first)
        # 최근 대화가 없으면 착각할 지난 기록도 없어 확인하지 않는다.
        assert intent.payloads == []
        return model, await runtime.run(turn)


@pytest.mark.asyncio
@pytest.mark.parametrize("history_first", [False, True])
async def test_unchecked_answer_is_sent_back_to_check_map(open_saver, repo, user_id, history_first):
    # 비슷한 문장을 지운 최근 대화나 이력만 보고 "이미 삭제됐다"고 답한 상황.
    history = [_lookup_call("map_change_lookup", action="history")] if history_first else []
    lookup = _lookup_call(action="read_activity", activity_id="200")
    lookup.tool_calls[0]["id"] = "call_2"
    intent = FakeIntent(needs_map_check=True)
    model, result = await _run_after_first_turn(
        open_saver,
        repo,
        user_id,
        intent,
        [
            *history,
            AIMessage(content="이미 삭제된 상태입니다."),
            lookup,
            AIMessage(content="맵에서 찾지 못했습니다."),
        ],
    )
    assert result.message.ai_responses == ["맵에서 찾지 못했습니다."]
    assert result.state.model_calls == 3 + history_first
    # 맵을 확인한 뒤의 답은 다시 판단하지 않는다.
    assert [p["answer"] for p in intent.payloads] == ["이미 삭제된 상태입니다."]
    assert "맵을 확인하지 않은 답" in str(model.calls[2 + history_first][-1].content)
    # 돌려보낸 답과 안내는 다음 호출에 남기지 않는다.
    assert not any("이미 삭제된 상태" in str(message.content) for message in model.calls[-1])


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("verdict", "answers"),
    [
        (True, ["이미 삭제됐어요.", "어느 문장을 지울까요?"]),
        (False, ["어느 문장을 지울까요?"]),
        # 판단하지 못하면 답을 막지 않는다.
        (None, ["어느 문장을 지울까요?"]),
    ],
)
async def test_answer_is_sent_back_at_most_once(open_saver, repo, user_id, verdict, answers):
    model, result = await _run_after_first_turn(
        open_saver,
        repo,
        user_id,
        FakeIntent(needs_map_check=verdict),
        [AIMessage(content=answer) for answer in answers],
    )
    assert result.message.ai_responses == [answers[-1]]
    assert len(model.calls) - 1 == result.state.model_calls == len(answers)


async def _run_with_organize(
    open_saver, repo, user_id, intent, answers, failures=0, failed_plan=None
):
    """정리 도구가 있는 첫 요청을 실행한다. 최근 대화는 없다."""
    organized = []

    async def organize(arguments, context):
        organized.append(arguments)
        if len(organized) <= failures:
            if failed_plan:
                return ToolResult(data={"plan": failed_plan})
            raise ToolDispatchError("invalid_plan", "원문에 없는 값이 있습니다.")
        return ToolResult(data={"status": "no_candidates"})

    async def lookup(arguments, context):
        return ToolResult(data={"blocks": []})

    turn = await new_turn(repo, user_id, "회의록 작성, 일정 조율")

    async def call_organize():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        refs = [f"message:{message.id}"]
        call = _lookup_call("experience_organize", instruction="정리", source_refs=refs)
        call.tool_calls[0]["id"] = f"organize_{len(organized)}"
        return call

    model = ScriptedModel([call_organize if answer == "organize" else answer for answer in answers])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"experience_lookup": lookup, "experience_organize": organize}),
            intent=intent,
        )
        return model, organized, await runtime.run(turn)


@pytest.mark.asyncio
async def test_asking_permission_instead_of_organizing_is_sent_back(open_saver, repo, user_id):
    intent = FakeIntent(needs_map_check=False, needs_organize=True)
    model, organized, result = await _run_with_organize(
        open_saver,
        repo,
        user_id,
        intent,
        [AIMessage(content="정리해 둘까요?"), "organize", AIMessage(content="확인했어요.")],
    )
    assert len(organized) == 1 and result.message.ai_responses == ["확인했어요."]
    assert "experience_organize를 호출하세요" in str(model.calls[1][-1].content)
    # 정리를 시도한 뒤의 답은 다시 판단하지 않는다.
    assert [p["answer"] for p in intent.payloads] == ["정리해 둘까요?"]


@pytest.mark.asyncio
async def test_missed_experience_is_sent_back_only_once_even_after_lookup(
    open_saver, repo, user_id
):
    intent = FakeIntent(needs_map_check=False, needs_organize=True)
    _, organized, result = await _run_with_organize(
        open_saver,
        repo,
        user_id,
        intent,
        [
            AIMessage(content="정리해 둘까요?"),
            _lookup_call(action="read_activity", activity_id="200"),
            AIMessage(content="이미 있는 내용이에요."),
        ],
    )
    assert organized == [] and result.message.ai_responses == ["이미 있는 내용이에요."]
    assert result.state.model_calls == 3 and len(intent.payloads) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("verdict", [False, None])
async def test_plain_answer_is_sent_when_nothing_was_missed(open_saver, repo, user_id, verdict):
    # None은 판단하지 못한 경우다. 답을 막지 않는다.
    _, organized, result = await _run_with_organize(
        open_saver,
        repo,
        user_id,
        FakeIntent(needs_map_check=verdict),
        [AIMessage(content="나중에 물어봐 주세요.")],
    )
    assert organized == [] and result.message.ai_responses == ["나중에 물어봐 주세요."]
    assert result.state.model_calls == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("retries", [True, False])
async def test_giving_up_after_failed_organize_is_sent_back_once(
    open_saver, repo, user_id, retries
):
    """정리가 거절됐는데 무엇을 정리할지 되묻고 끝내면 저장이 빠진다."""
    second = ["organize"] if retries else []
    model, organized, result = await _run_with_organize(
        open_saver,
        repo,
        user_id,
        None,
        [
            "organize",
            AIMessage(content="무엇을 정리할까요?"),
            *second,
            AIMessage(content="정리하지 못했어요."),
        ],
        failures=1,
    )
    assert result.message.ai_responses == ["정리하지 못했어요."]
    assert len(organized) == 1 + retries
    assert "정리가 실패해" in str(model.calls[2][-1].content)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("reason", "organized_count"),
    [("내용인지 판단하지 못했습니다.", 2), (TOO_LONG_REASON, 1)],
)
async def test_organize_finished_without_a_plan_is_retried_once(
    open_saver, repo, user_id, reason, organized_count
):
    _, organized, result = await _run_with_organize(
        open_saver,
        repo,
        user_id,
        None,
        ["organize", AIMessage(content="못 했어요."), "organize", AIMessage(content="확인했어요.")],
        failures=1,
        failed_plan={"status": "failed", "followup": {"reason": reason}},
    )
    assert len(organized) == organized_count
    assert result.message.ai_responses == ["확인했어요." if organized_count == 2 else "못 했어요."]
