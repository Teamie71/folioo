"""프로그램 설명: 변경안의 메인 서버 저장·응답 유실 확인·충돌·복구 테스트

메인 서버는 저장 API 대역을 쓰고, 요청·대화 기록은 일회용 테스트 DB를 쓴다.

작성자: 최진혁
최초 작성일: 2026.12.21
"""

from uuid import UUID

import httpx
import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.backend import (
    ActivityVersionConflictError,
    BackendCommitError,
    CommitRecoveryResult,
)
from features.experience_agent.integrations.contracts import CommitResult
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolResult
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)

DRAFT = DraftState(
    version=1,
    items=(
        {
            "item_id": "o1-1",
            "action": "add",
            "parent_id": "300",
            "parent_item_id": None,
            "slot_id": "TASK.SUMMARY",
            "content": "정산 검수 자동화",
            "after_id": None,
            "source_refs": ["message:1"],
            "candidate_ids": ["auto"],
        },
        {
            "item_id": "o1-2",
            "action": "add",
            "parent_item_id": "o1-1",
            "slot_id": "TASK.BASIC.RESULT",
            "content": "하루 2시간 → 10분 단축",
            "source_refs": ["message:1"],
            "candidate_ids": ["auto"],
        },
    ),
)


def result_for(request_id: str) -> CommitResult:
    return CommitResult(
        request_id=request_id,
        previous_version=42,
        map_version=43,
        activity_id="200",
        previous_activity_version=7,
        activity_version=8,
        revert_to_version=42,
        can_revert=True,
        applied=[
            {"item_id": "o1-1", "block_id": "901", "path": "인턴 > 담당업무", "action": "add"},
            {"item_id": "o1-2", "block_id": "902", "path": "인턴 > 담당업무", "action": "add"},
        ],
    )


class FakeCommitter:
    """메인 서버 저장 API 대역. 보낸 요청과 확인 조회를 기록한다."""

    def __init__(self, commit=None, found=None):
        self.sent, self.checked = [], []
        self._commit, self._found = commit, found

    async def commit(self, **kwargs):
        self.sent.append(kwargs)
        if isinstance(self._commit, Exception):
            raise self._commit
        return result_for(kwargs["request_id"])

    async def get_commit(self, request_id):
        self.checked.append(request_id)
        if isinstance(self._found, Exception):
            raise self._found
        if self._found:
            return CommitRecoveryResult(True, result_for(request_id))
        return CommitRecoveryResult(False)


async def run_with(repo, user_id, open_saver, committer, maps=None):
    turn = await new_turn(repo, user_id, "정산 검수 자동화 경험을 정리해줘")

    async def organize(args, context):
        return ToolResult(data={"status": "planned"}, draft=DRAFT)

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

    model = ScriptedModel([choose, AIMessage(content="담당업무에 정리했어요.")])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            maps or MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"experience_organize": organize}),
            committer=committer,
        )
        return turn, await runtime.run(turn)


@pytest.mark.asyncio
async def test_draft_is_saved_without_internal_fields_and_turn_records_result(
    open_saver, repo, user_id
):
    committer = FakeCommitter()
    turn, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "completed"
    sent = committer.sent[0]
    assert (sent["activity_id"], sent["base_activity_version"], sent["base_map_version"]) == (
        "200",
        7,
        42,
    )
    items = [item.model_dump(mode="json", exclude_none=True) for item in sent["items"]]
    assert items[0] == {
        "item_id": "o1-1",
        "action": "add",
        "parent_id": "300",
        "slot_id": "TASK.SUMMARY",
        "content": "정산 검수 자동화",
    }
    assert all("source_refs" not in item and "candidate_ids" not in item for item in items)
    assert result.request.committed_version == 43
    assert result.message.ai_responses == ["담당업무에 정리했어요."]
    assert committer.checked == []


@pytest.mark.asyncio
async def test_lost_response_checks_actual_commit_instead_of_resending(open_saver, repo, user_id):
    committer = FakeCommitter(commit=httpx.ReadTimeout("유실"), found=True)
    _, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "completed" and result.request.committed_version == 43
    assert len(committer.sent) == 1 and len(committer.checked) == 1


@pytest.mark.asyncio
async def test_lost_response_with_no_visible_result_remains_unconfirmed(open_saver, repo, user_id):
    committer = FakeCommitter(commit=httpx.ReadTimeout("응답 유실"), found=False)
    _, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "blocked" and result.code == "commit_check_required"
    assert len(committer.sent) == 1 and len(committer.checked) == 1


@pytest.mark.parametrize("error", [httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout])
@pytest.mark.asyncio
async def test_commit_connection_failure_is_retryable_without_lookup(
    open_saver, repo, user_id, error
):
    committer = FakeCommitter(commit=error("연결 실패"))
    _, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "failed" and result.code == "commit_not_applied"
    assert result.request.retryable
    assert len(committer.sent) == 1 and committer.checked == []


@pytest.mark.parametrize(
    ("error", "code"),
    [
        (
            ActivityVersionConflictError(
                409, {"code": "EXPERIENCE_MAP4093", "message": "활동 버전 충돌"}
            ),
            "commit_conflict",
        ),
        (
            BackendCommitError(
                422,
                {
                    "code": "EXPERIENCE_MAP4224",
                    "details": {
                        "item_id": "o1-2",
                        "code": "DUPLICATE_SLOT",
                        "reason": "같은 칸이 이미 있습니다.",
                        "required_condition": "칸 하나",
                        "recovery": "repair",
                    },
                },
            ),
            "commit_rejected",
        ),
    ],
)
@pytest.mark.asyncio
async def test_conflict_and_rejection_stop_without_checking_or_retrying(
    open_saver, repo, user_id, error, code
):
    committer = FakeCommitter(commit=error)
    _, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "failed" and result.code == code
    assert len(committer.sent) == 1 and committer.checked == []


@pytest.mark.asyncio
async def test_unconfirmed_commit_keeps_request_running_and_resume_confirms_it(
    open_saver, repo, user_id
):
    committer = FakeCommitter(commit=httpx.ReadTimeout("유실"), found=RuntimeError("조회 실패"))
    turn, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "blocked" and result.code == "commit_check_required"
    request = await repo.requests.get_request(user_id, str(turn.request_id))
    assert request.status == "running"

    # 복구는 저장을 다시 보내지 않고 같은 request_id의 실제 결과만 확인한다.
    later = FakeCommitter(found=True)
    async with open_saver() as (_, saver):
        resumed = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([]),
            committer=later,
        ).resume(turn, owner_token=UUID(request.owner_token))
    assert resumed.status == "completed" and resumed.request.committed_version == 43
    assert later.sent == [] and later.checked == [str(turn.request_id)]
    assert resumed.message.ai_responses == ["담당업무에 정리했어요."]


@pytest.mark.asyncio
async def test_cancel_while_commit_is_in_flight_waits_for_check_instead_of_failing(
    open_saver, clean_db, user_id
):
    """보낸 뒤 취소되면 이미 저장됐을 수 있으므로 실패로 닫지 않는다."""
    import asyncio

    from features.experience_agent.storage import ExperienceRepository

    repository = ExperienceRepository(clean_db, lease_seconds=1)
    release = asyncio.Event()

    class SlowCommitter(FakeCommitter):
        async def commit(self, **kwargs):
            self.sent.append(kwargs)
            await repository.requests.request_cancellation(user_id, kwargs["request_id"])
            await release.wait()
            return result_for(kwargs["request_id"])

    committer = SlowCommitter()
    turn, result = await asyncio.wait_for(
        run_with(repository, user_id, open_saver, committer), timeout=5
    )
    release.set()
    assert result.status == "blocked" and result.code == "commit_check_required"
    request = await repository.requests.get_request(user_id, str(turn.request_id))
    assert request.status == "running" and len(committer.sent) == 1

    await clean_db.execute(
        "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' "
        "WHERE user_id=$1 AND request_id=$2",
        int(user_id),
        turn.request_id,
    )
    confirmed = FakeCommitter(found=True)
    async with open_saver() as (_, saver):
        settled = await AgentRuntime(
            repository,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([]),
            committer=confirmed,
        ).settle_expired(user_id, str(turn.request_id))
    assert settled.status == "completed"
    assert settled.request.committed_version == 43
    assert "이미 맵에 반영" in settled.message.ai_responses[0]
    assert confirmed.sent == [] and confirmed.checked == [str(turn.request_id)]


@pytest.mark.asyncio
async def test_cancel_before_commit_is_not_left_waiting_for_check(open_saver, repo, user_id):
    """마지막 AI 답 뒤에 중지되면 저장 요청을 checkpoint에 남기지 않고 바로 닫는다."""

    class StopAfterLastAnswer(MemoryMapReader):
        async def check_execution(self, requests, **kwargs):
            result = await super().check_execution(requests, **kwargs)
            # AI 앞뒤, 도구 앞뒤, AI 앞뒤를 확인한 다음이다.
            if self.checks == 6:
                await requests.request_cancellation(user_id, kwargs["request_id"])
            return result

    committer = FakeCommitter()
    maps = StopAfterLastAnswer(user_id)
    turn, result = await run_with(repo, user_id, open_saver, committer, maps)
    assert result.status == "failed" and result.request.error["code"] == "cancelled"
    assert committer.sent == [] and maps.checks == 7
    thread = f"experience-agent:v1:{user_id}:200:{turn.session_id}:{turn.request_id}"
    async with open_saver() as (_, saver):
        saved = await AgentRuntime(
            repo, maps, saver, model=ScriptedModel([]), committer=committer
        ).graph.aget_state({"configurable": {"thread_id": thread, "checkpoint_ns": ""}})
    assert saved.values["final_responses"] and saved.values.get("commit_request") is None


@pytest.mark.asyncio
async def test_commit_request_is_in_checkpoint_before_it_is_sent(
    open_saver, repo, user_id, monkeypatch
):
    """전송 중 서버가 꺼져도 복구가 저장 여부를 확인할 수 있도록 먼저 기록한다."""
    seen = {}

    class CheckingCommitter(FakeCommitter):
        graph = None

        async def commit(self, **kwargs):
            thread = f"experience-agent:v1:{user_id}:200:{self.session_id}:{kwargs['request_id']}"
            snapshot = await self.graph.aget_state(
                {"configurable": {"thread_id": thread, "checkpoint_ns": ""}}
            )
            seen["phase"] = snapshot.values["phase"]
            seen["saved"] = [i["item_id"] for i in snapshot.values["commit_request"]["items"]]
            return await super().commit(**kwargs)

    committer = CheckingCommitter()
    original_init = AgentRuntime.__init__

    def init(self, *args, **kwargs):
        original_init(self, *args, **kwargs)
        committer.graph = self.graph

    monkeypatch.setattr(AgentRuntime, "__init__", init)
    session = await repo.sessions.get_or_create_session(user_id, "200")
    committer.session_id = session.session_id
    _, result = await run_with(repo, user_id, open_saver, committer)
    assert result.status == "completed"
    assert seen == {"phase": "commit_pending", "saved": ["o1-1", "o1-2"]}


@pytest.mark.asyncio
async def test_resume_after_saved_result_completes_without_calling_server(
    open_saver, repo, user_id
):
    """저장 결과까지 기록한 뒤 꺼졌다면 서버에 묻지 않고 그 결과로 완료한다."""
    from features.experience_agent.agent.checkpoint import checkpoint_config
    from features.experience_agent.agent.commit import build_commit_request
    from features.experience_agent.agent.state import create_initial_state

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
    state = state.model_copy(update={"draft": DRAFT})
    values = {
        **state.checkpoint_values(),
        "final_responses": ["정리했어요."],
        "phase": "committed",
        "commit_request": build_commit_request(state).model_dump(mode="json"),
        "commit_result": result_for(str(turn.request_id)).model_dump(mode="json"),
    }
    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(repo, maps, saver, model=ScriptedModel([]), committer=committer)
        await runtime.graph.aupdate_state(
            checkpoint_config(state.request), values, as_node="commit"
        )
        result = await runtime.resume(turn, owner_token=UUID(started.request.owner_token))
    assert result.status == "completed" and result.request.committed_version == 43
    assert committer.sent == [] and committer.checked == []
