"""프로그램 설명: experience_organize 도구의 후보 추출→선택 대기·바로 정리 연결 테스트

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 후보 0·1·2개 분기, 선택 원문 위임, 원문 참조 검사 [FO-252] |

LLM은 후보 추출·계획 모델 대역을 사용한다.
"""

from datetime import UTC, datetime

import pytest

from features.experience_agent.agent.state import DraftState
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.experience_organize.candidates import (
    CandidateBatch,
    CandidateGroups,
)
from features.experience_agent.tools.experience_organize.handler import (
    SELECTION_TTL,
    build_organize_handler,
)
from features.experience_agent.tools.experience_organize.planning.map_policy import MapPolicy
from features.experience_agent.tools.experience_organize.planning.planner import TwoStepPlanner
from features.experience_agent.tools.experience_organize.planning.planning import (
    build_selected_organize_handler,
)
from features.experience_agent.tools.experience_organize.tool import ExperienceOrganizeInput
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_planner import (
    ACTIVITY,
    MESSAGE,
    FakeCatalog,
    FakeModel,
    FakeReader,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selected_file_context import (
    REQUEST,
)

NOW = datetime(2026, 12, 21, 12, tzinfo=UTC)


class Candidates:
    """원문 인용 목록을 받아 후보 추출 결과를 돌려주는 대역."""

    def __init__(self, *quotes):
        self.quotes = quotes
        self.calls = 0

    async def extract(self, payload):
        self.calls += 1
        segment = payload["segments"][0]["segment_id"]
        return CandidateBatch.model_validate(
            {
                "inspected_segment_ids": [s["segment_id"] for s in payload["segments"]],
                "candidates": [
                    {"summary": quote, "evidence": [{"segment_id": segment, "quote": quote}]}
                    for quote in self.quotes
                ],
            }
        )

    async def reconcile(self, payload):
        return CandidateGroups(groups=())


def context(sources=(MESSAGE,), draft=DraftState()):
    return ToolExecutionContext(
        request=REQUEST, activity=ACTIVITY, tool_call_id="call", sources=sources, draft=draft
    )


def args(*refs):
    return ExperienceOrganizeInput(instruction="정리해줘", source_refs=refs or ("message:1",))


class Recorder:
    def __init__(self):
        self.calls = []

    async def __call__(self, args, context):
        self.calls.append((args, context))
        return ToolResult(data={"status": "planned"})


@pytest.mark.asyncio
async def test_two_experiences_wait_for_user_selection():
    selected = Recorder()
    handle = build_organize_handler(
        selected,
        Candidates("결제 오류를 해결했다", "검수 업무를 자동화해서 하루 2시간을 줄였다"),
        now=lambda: NOW,
    )
    result = await handle(args(), context())
    assert result.requires_input and selected.calls == []
    assert result.data["status"] == "selection_required"
    event = result.data["selection"]
    assert [c["summary"] for c in event["candidates"]] == [
        "결제 오류를 해결했다",
        "검수 업무를 자동화해서 하루 2시간을 줄였다",
    ]
    assert "source_spans" not in str(event) and "message:1" not in str(event)
    (work,) = result.active_work
    assert work.kind == "selection" and work.expires_at == NOW + SELECTION_TTL
    assert result.draft is None


@pytest.mark.asyncio
async def test_single_experience_is_organized_without_asking():
    """후보가 하나면 선택 없이 경험별 원문 묶음을 만들어 바로 변경안을 작성한다."""
    policy = MapPolicy(FakeReader(), FakeCatalog())

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 업무 자동화로 하루 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    def facts(payload):
        (experience,) = payload["experiences"]
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": experience["candidate_id"],
                    "statement": "검수 업무 자동화로 하루 2시간 절감",
                    "source_refs": [experience["quotes"][0]["source_ref"]],
                }
            ],
            "unused": [
                {
                    "candidate_id": experience["candidate_id"],
                    "source_ref": c["source_ref"],
                    "reason": "관계없음",
                }
                for c in experience["context"]
            ],
            "same_episodes": [{"candidate_id": experience["candidate_id"], "anchor_alias": "b_2"}],
        }

    model = FakeModel(facts, write)
    selected = build_selected_organize_handler(
        TwoStepPlanner(model, policy), policy, existing_contents=policy.existing_contents
    )
    handle = build_organize_handler(
        selected, Candidates("검수 업무를 자동화해서 하루 2시간을 줄였다"), now=lambda: NOW
    )
    result = await handle(args(), context())
    assert not result.requires_input and result.active_work is None
    assert result.data["experience"]["summary"] == "검수 업무를 자동화해서 하루 2시간을 줄였다"
    assert [item["content"] for item in result.draft.items] == [
        "검수 업무 자동화로 하루 2시간 절감"
    ]
    # 바로 정리한 경험의 원문 묶음도 상태에 남아 다음 보완·근거 확인에 쓴다.
    roles = {source.location["role"] for source in result.sources}
    assert roles >= {"quote"}
    assert all(source.location["candidate_id"] == "candidate-1" for source in result.sources)


@pytest.mark.asyncio
async def test_no_experience_returns_reason_without_change():
    handle = build_organize_handler(Recorder(), Candidates(), now=lambda: NOW)
    result = await handle(args(), context())
    assert result.data["status"] == "no_candidates" and result.draft is None


@pytest.mark.asyncio
async def test_selected_sources_go_straight_to_planning_and_bad_refs_are_rejected():
    selected = Recorder()
    candidates = Candidates("x")
    handle = build_organize_handler(selected, candidates, now=lambda: NOW)
    chosen = MESSAGE.model_copy(
        update={
            "source_id": "selected:1",
            "location": {**MESSAGE.location, "selection_id": "s", "candidate_id": "c"},
        }
    )
    await handle(args("selected:1"), context((MESSAGE, chosen)))
    assert len(selected.calls) == 1 and candidates.calls == 0
    with pytest.raises(ToolDispatchError, match="확보하지 않은 원문"):
        await handle(args("message:9"), context())
    with pytest.raises(ToolDispatchError, match="함께 정리할 수 없습니다"):
        await handle(args("message:1", "selected:1"), context((MESSAGE, chosen)))


async def run_runtime(repo, user_id, open_saver, text, candidates, selected, committer=None):
    """실제 실행기·그래프·checkpoint로 도구 호출부터 대기·저장까지 확인한다."""
    from langchain_core.messages import AIMessage

    from features.experience_agent.agent.runtime import AgentRuntime
    from features.experience_agent.tools import ToolRegistry
    from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
        MemoryMapReader,
        ScriptedModel,
        new_turn,
    )

    turn = await new_turn(repo, user_id, text)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "organize",
                    "name": "experience_organize",
                    "args": {"instruction": "정리해줘", "source_refs": [f"message:{message.id}"]},
                }
            ],
        )

    model = ScriptedModel([choose, AIMessage(content="담당업무에 정리했어요.")])
    handle = build_organize_handler(selected, candidates)
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"experience_organize": handle}),
            committer=committer,
        )
        return await runtime.run(turn), model


@pytest.mark.asyncio
async def test_runtime_stops_and_keeps_selection_when_two_experiences_found(
    open_saver, repo, user_id
):
    selected = Recorder()
    result, model = await run_runtime(
        repo,
        user_id,
        open_saver,
        "결제 오류를 해결했다. 검수 업무를 자동화했다.",
        Candidates("결제 오류를 해결했다", "검수 업무를 자동화했다"),
        selected,
    )
    assert result.status == "awaiting_input" and selected.calls == []
    # 선택을 기다리는 동안 에이전트는 더 답하지 않는다.
    assert len(model.calls) == 1
    (work,) = [w for w in result.state.active_work if w.kind == "selection"]
    assert len(work.payload["candidates"]) == 2
    request = await repo.requests.get_request(user_id, str(result.state.request.request_id))
    assert request.status == "running"


@pytest.mark.asyncio
async def test_runtime_organizes_single_experience_and_saves_it(open_saver, repo, user_id):
    from tests.test_features.test_experience_agent.test_agent.test_agent_commit import (
        DRAFT,
        FakeCommitter,
    )

    seen = []

    async def selected(args, context):
        seen.append((args.source_refs, context.sources))
        return ToolResult(data={"status": "planned"}, draft=DRAFT)

    committer = FakeCommitter()
    result, _ = await run_runtime(
        repo,
        user_id,
        open_saver,
        "검수 업무를 자동화해서 하루 2시간을 줄였다.",
        Candidates("검수 업무를 자동화해서 하루 2시간을 줄였다"),
        selected,
        committer,
    )
    assert result.status == "completed" and result.request.committed_version == 43
    refs, sources = seen[0]
    by_id = {s.source_id: s for s in sources}
    assert all(by_id[ref].location["role"] == "quote" for ref in refs)
    # 바로 정리한 경험의 원문 묶음이 실행 상태에도 남는다.
    assert any(s.location.get("candidate_id") == "candidate-1" for s in result.state.sources)
    assert len(committer.sent) == 1
    # 원문은 상태에만 남고, 에이전트가 다시 받는 도구 결과에는 출처 이름만 담긴다.
    import json

    tool_result = next(m for m in result.state.tool_messages if m["type"] == "tool")
    payload = json.loads(tool_result["data"]["content"])
    assert payload["sources"] and all(set(s) == {"source_id", "kind"} for s in payload["sources"])
