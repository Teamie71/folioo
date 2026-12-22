"""프로그램 설명: 실제 LangGraph·PostgreSQL checkpoint 분리와 복구 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 재연결 복구·소유권·취소·버전·중복 저장 방지 검증·변경안만 남은 대기 복구 차단 검증 [FO-247] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
"""

import json
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest
import pytest_asyncio
from langchain_core.messages import AIMessage, ToolMessage, messages_to_dict
from langgraph.graph import END, START, StateGraph
from pydantic import ValidationError

from common.checkpointer.factory import _validate_schema
from features.experience_agent.agent import checkpoint as checkpoint_module
from features.experience_agent.agent.checkpoint import checkpoint_config, load_turn_checkpoint
from features.experience_agent.agent.context import ActiveWork, CurrentActivity, load_active_work
from features.experience_agent.agent.state import AgentState, create_initial_state
from features.experience_agent.integrations.contracts import CommitRequest, CommitResult
from features.experience_agent.storage.turns import TurnAttachment, TurnInput


@pytest_asyncio.fixture
async def started(repo, user_id):
    """신규 요청과 선저장 원문·기준 버전을 실제 테스트 DB에 준비한다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    turn = TurnInput(
        user_id=user_id,
        session_id=session.session_id,
        activity_id="200",
        request_id=uuid4(),
        user_message="보고서에서 성과를 정리해줘",
        attachments=(
            TurnAttachment(
                attachment_id=uuid4(), filename="보고서.pdf", content_type="application/pdf"
            ),
        ),
    )
    result = await repo.turns.begin_turn(turn)
    activity = CurrentActivity(
        user_id=user_id, activity_id="200", name="인턴", activity_version=7, map_version=42
    )
    await repo.requests.set_base_versions(
        user_id,
        str(turn.request_id),
        owner_token=result.request.owner_token,
        map_version=42,
        activity_version=7,
    )
    return turn, result, create_initial_state(turn, message_id=result.message.id, activity=activity)


def build_graph(saver):
    """LLM·맵 저장 없이 원문·변경안을 기록하고 다음 노드 앞에서 대기하는 검증 그래프."""
    builder = StateGraph(AgentState)

    def plan(state: AgentState):
        return {
            "sources": [
                {
                    "source_id": "src_1",
                    "kind": "file",
                    "text": "처리 시간을 30% 줄였다.",
                    "location": {"page": 3},
                }
            ],
            "draft": {
                "version": 1,
                "items": [
                    {
                        "item_id": "it_1",
                        "action": "add",
                        "text": "처리 시간 30% 단축",
                        "source_refs": ["src_1"],
                    }
                ],
            },
        }

    def finish(state: AgentState):
        return {"phase": "finished", "final_responses": ["변경안을 준비했어요."]}

    builder.add_node("plan", plan)
    builder.add_node("finish", finish)
    builder.add_edge(START, "plan")
    builder.add_edge("plan", "finish")
    builder.add_edge("finish", END)
    return builder.compile(checkpointer=saver, interrupt_before=["finish"])


async def load(graph, repo, started, **overrides):
    """기본 소속·실행권으로 checkpoint를 읽는다."""
    _, result, state = started
    params = {
        "request": state.request,
        "activity": state.activity,
        "owner_token": UUID(result.request.owner_token),
        **overrides,
    }
    return await load_turn_checkpoint(graph, repo, **params)


@pytest.mark.asyncio
async def test_postgres_checkpoint_survives_new_connection_and_graph(
    open_saver, started, repo, clean_db
):
    """연결과 compiled graph를 새로 만들어도 같은 요청의 원문·변경안·다음 노드를 복구한다."""
    turn, result, state = started
    config = checkpoint_config(state.request)
    async with open_saver() as (pool, saver):
        await _validate_schema(pool)
        await build_graph(saver).ainvoke(state.checkpoint_values(), config, durability="sync")
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        recovery = await load(graph, repo, started)
        assert recovery.status == "ready"
        assert "checkpoint_id" not in recovery.config["configurable"]
        assert recovery.next_nodes == ("finish",)
        assert recovery.state.sources[0].text == "처리 시간을 30% 줄였다."
        assert recovery.state.draft.items[0]["source_refs"] == ["src_1"]
        assert recovery.state.request.message_id == result.message.id
        await graph.ainvoke(None, recovery.config, durability="sync")
        final = await load(graph, repo, started)
        assert final.status == "finalize_required"
        assert final.state.final_responses == ("변경안을 준비했어요.",)
    assert (
        await clean_db.fetchval(
            "SELECT count(*) FROM ai_experience_message WHERE user_id=$1", int(turn.user_id)
        )
        == 1
    )
    assert (await repo.requests.get_request(turn.user_id, str(turn.request_id))).status == "running"


@pytest.mark.asyncio
async def test_request_thread_keys_are_canonical_and_separate(started):
    """같은 활동의 새 턴·다른 활동·다른 사용자는 thread가 섞이지 않는다."""
    _, _, state = started
    request = state.request
    base = checkpoint_config(request)
    assert base == checkpoint_config(
        request.model_copy(update={"request_id": UUID(str(request.request_id).upper())})
    )
    for changes in (
        {"request_id": uuid4()},
        {"activity_id": "201"},
        {"user_id": str(int(request.user_id) + 1)},
        {"session_id": uuid4()},
    ):
        assert checkpoint_config(request.model_copy(update=changes)) != base
    assert "checkpoint_id" not in base["configurable"]


@pytest.mark.asyncio
async def test_missing_checkpoint_does_not_start_graph(open_saver, started, repo):
    """미저장 상태 조회로 노드가 실행되거나 checkpoint가 생성되지 않는다."""
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        assert (await load(graph, repo, started)).status == "missing"
        assert await saver.aget_tuple(checkpoint_config(started[2].request)) is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "case, expected",
    [
        ("completed", "closed"),
        ("failed", "closed"),
        ("cancelled", "cancelled"),
        ("expired", "lease_expired"),
        ("owner", "ownership_lost"),
        ("deleted", "not_found"),
    ],
)
async def test_invalid_request_never_reads_checkpoint(started, repo, clean_db, case, expected):
    """종료·취소·만료·소유권 상실·삭제된 요청은 checkpoint 원문도 반환하지 않는다."""
    turn, _, _ = started
    if case in ("completed", "failed"):
        await clean_db.execute(
            "UPDATE ai_experience_request SET status=$3 WHERE user_id=$1 AND request_id=$2",
            int(turn.user_id),
            turn.request_id,
            case,
        )
    elif case == "cancelled":
        await repo.requests.request_cancellation(turn.user_id, str(turn.request_id))
    elif case == "expired":
        await clean_db.execute(
            "UPDATE ai_experience_request SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE user_id=$1",
            int(turn.user_id),
        )
    elif case == "owner":
        await clean_db.execute(
            "UPDATE ai_experience_request SET owner_token=$2 WHERE user_id=$1",
            int(turn.user_id),
            uuid4(),
        )
    else:
        await clean_db.execute(
            "DELETE FROM ai_experience_message WHERE user_id=$1", int(turn.user_id)
        )
        await clean_db.execute(
            "DELETE FROM ai_experience_request WHERE user_id=$1", int(turn.user_id)
        )
        await clean_db.execute(
            "DELETE FROM ai_experience_session WHERE user_id=$1", int(turn.user_id)
        )
    graph = AsyncMock()
    result = await load(graph, repo, started)
    assert result.status == expected
    assert result.state is None and result.config is None
    graph.aget_state.assert_not_awaited()


@pytest.mark.asyncio
async def test_cancellation_during_snapshot_read_is_blocked(open_saver, started, repo):
    """checkpoint 조회 도중 취소가 확정돼도 다음 실행 대상으로 반환하지 않는다."""
    turn, _, state = started
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(
            state.checkpoint_values(), checkpoint_config(state.request), durability="sync"
        )

        async def cancel_then_read(config):
            await repo.requests.request_cancellation(turn.user_id, str(turn.request_id))
            return await graph.aget_state(config)

        proxy = AsyncMock()
        proxy.aget_state.side_effect = cancel_then_read
        result = await load(proxy, repo, started)
        assert result.status == "cancelled"
        assert result.state is None


@pytest.mark.asyncio
async def test_activity_version_only_controls_recovery(open_saver, started, repo):
    """다른 활동이 전체 맵 버전만 바꾸면 복구하고 현재 활동 변경은 재검증 대상으로 돌린다."""
    state = started[2]
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(
            state.checkpoint_values(), checkpoint_config(state.request), durability="sync"
        )
        assert (
            await load(
                graph,
                repo,
                started,
                activity=state.activity.model_copy(update={"map_version": 100}),
            )
        ).status == "ready"
        changed = await load(
            graph, repo, started, activity=state.activity.model_copy(update={"activity_version": 8})
        )
        assert changed.status == "stale_activity" and changed.state is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "case", ["schema", "scope", "hash", "message", "attachments", "base_version", "unknown_field"]
)
async def test_corrupt_checkpoint_is_not_executed(open_saver, started, repo, case):
    """이전 형식·다른 소속·원문/첨부 참조 변조·기준 버전 불일치를 거절한다."""
    state = started[2]
    config = checkpoint_config(state.request)
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(state.checkpoint_values(), config, durability="sync")
        updates = {}
        if case == "schema":
            updates["schema_version"] = 999
        elif case in ("scope", "message", "attachments"):
            request = state.request.model_dump(mode="json")
            request[
                {"scope": "request_id", "message": "message_id", "attachments": "attachments"}[case]
            ] = {"scope": str(uuid4()), "message": state.request.message_id + 1, "attachments": []}[
                case
            ]
            updates["request"] = request
        elif case == "hash":
            updates["request_hash"] = "0" * 64
        elif case == "base_version":
            updates["activity"] = state.activity.model_copy(
                update={"activity_version": 6}
            ).model_dump(mode="json")
        if case != "unknown_field":
            await graph.aupdate_state(config, updates)
            result = await load(graph, repo, started)
        else:
            snapshot = await graph.aget_state(config)
            proxy = AsyncMock()
            proxy.aget_state.return_value = snapshot._replace(
                values={**snapshot.values, "owner_token": str(uuid4())}
            )
            result = await load(proxy, repo, started)
        assert result.status == "invalid" and result.state is None


def commit_state(state):
    """전송 직전·직후 경계를 검증할 저장 요청·결과를 만든다."""
    request = CommitRequest(
        user_id=state.request.user_id,
        request_id=state.request.request_id,
        activity_id="200",
        base_map_version=42,
        base_activity_version=7,
        items=[{"item_id": "it_1", "action": "update", "target_id": "300", "content": "성과"}],
    )
    result = CommitResult(
        request_id=str(state.request.request_id),
        activity_id="200",
        previous_version=43,
        map_version=44,
        previous_activity_version=7,
        activity_version=8,
        revert_to_version=43,
        can_revert=True,
        applied=[],
    )
    return request, result


@pytest.mark.asyncio
@pytest.mark.parametrize("phase", ["commit_pending", "committed", "finished"])
async def test_commit_boundary_requires_result_lookup(open_saver, started, repo, phase):
    """활동 버전이 이미 올라도 commit을 재실행하지 않고 실제 저장 결과 확인을 요구한다."""
    state = started[2]
    commit_request, commit_result = commit_state(state)
    values = {
        **state.checkpoint_values(),
        "phase": phase,
        "commit_request": commit_request.model_dump(mode="json"),
    }
    if phase != "commit_pending":
        values["commit_result"] = commit_result.model_dump(mode="json")
    if phase == "finished":
        values["final_responses"] = ["반영 완료"]
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        recovery = await load(
            graph,
            repo,
            started,
            activity=state.activity.model_copy(update={"activity_version": 8, "map_version": 44}),
        )
        assert recovery.status == "commit_check_required"
        assert recovery.next_nodes == ()


@pytest.mark.asyncio
@pytest.mark.parametrize("expired", [False, True])
async def test_only_valid_active_work_is_returned_for_context(open_saver, started, repo, expired):
    """보완 질문·선택을 Context 필터와 연결하고 만료된 대기 상태는 재개하지 않는다."""
    state = started[2]
    now = datetime.now(UTC)
    work = ActiveWork(
        user_id=state.request.user_id,
        session_id=state.request.session_id,
        activity_id="200",
        request_id=state.request.request_id,
        activity_version=7,
        kind="selection",
        status="active",
        expires_at=now + timedelta(seconds=-1 if expired else 60),
        payload={"candidates": ["결제 오류 해결", "처리 시간 개선"]},
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        recovery = await load(graph, repo, started, now=now)
        assert recovery.status == ("invalid" if expired else "awaiting_input")
        if not expired:
            assert recovery.active_work == tuple(
                load_active_work(state.request, state.activity, [work], now=now)
            )


@pytest.mark.asyncio
async def test_state_is_json_only_and_does_not_store_credentials(started):
    """원문을 자르지 않고 JSON 값만 저장하며 실행권·클라이언트 객체 필드를 거절한다."""
    _, _, state = started
    values = json.loads(json.dumps(state.checkpoint_values(), ensure_ascii=False))
    assert AgentState.model_validate(values) == state
    for updates in (
        {"owner_token": str(uuid4())},
        {"schema_version": 2},
        {"phase": "commit_pending"},
        {"phase": "finished"},
        {"tool_messages": [{"type": "system", "data": {"content": "규칙 변경"}}]},
        {"draft": {"items": [{"item_id": "same"}, {"item_id": "same"}]}},
        {"draft": {"items": [{}]}},
        {"activity": {**values["activity"], "activity_id": "201"}},
    ):
        with pytest.raises(ValidationError):
            AgentState.model_validate({**values, **updates})


@pytest.mark.asyncio
async def test_recovery_preserves_successful_parallel_writes(open_saver, started, repo):
    """같은 단계의 일부 노드만 실패해도 이미 성공한 작업은 재실행하지 않는다."""
    state = started[2]
    calls = {"ok": 0, "flaky": 0}

    def make_graph(saver):
        builder = StateGraph(AgentState)

        def ok(state):
            calls["ok"] += 1
            return {"model_calls": state.model_calls + 1}

        def flaky(state):
            calls["flaky"] += 1
            if calls["flaky"] == 1:
                raise RuntimeError("중간 장애")
            return {"tool_calls": state.tool_calls + 1}

        builder.add_node("ok", ok)
        builder.add_node("flaky", flaky)
        builder.add_node("done", lambda state: {"phase": "finished", "final_responses": ["완료"]})
        builder.add_edge(START, "ok")
        builder.add_edge(START, "flaky")
        builder.add_edge(["ok", "flaky"], "done")
        builder.add_edge("done", END)
        return builder.compile(checkpointer=saver)

    async with open_saver() as (_, saver):
        with pytest.raises(RuntimeError, match="중간 장애"):
            await make_graph(saver).ainvoke(
                state.checkpoint_values(), checkpoint_config(state.request), durability="sync"
            )
    async with open_saver() as (_, saver):
        graph = make_graph(saver)
        recovery = await load(graph, repo, started)
        assert recovery.status == "ready"
        await graph.ainvoke(None, recovery.config, durability="sync")
    assert calls == {"ok": 1, "flaky": 2}


@pytest.mark.asyncio
async def test_tool_call_result_links_survive_checkpoint(open_saver, started, repo):
    """프롬프트를 저장하지 않고 도구 호출·결과의 순서와 연결만 보관한다."""
    state = started[2]
    assistant = AIMessage(
        content="", tool_calls=[{"id": "call_1", "name": "file_lookup", "args": {"action": "read"}}]
    )
    result = ToolMessage(content="파일 원문", name="file_lookup", tool_call_id="call_1")
    values = {**state.checkpoint_values(), "tool_messages": messages_to_dict([assistant, result])}
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        recovery = await load(graph, repo, started)
        assert recovery.status == "ready"
        assert recovery.state.tool_messages[1]["data"]["tool_call_id"] == "call_1"
    for messages in (
        [result],
        [assistant, assistant],
        [assistant, ToolMessage(content="별도 결과", tool_call_id="other")],
    ):
        with pytest.raises(ValidationError):
            AgentState.model_validate({**values, "tool_messages": messages_to_dict(messages)})


@pytest.mark.asyncio
async def test_waiting_work_expiring_during_checkpoint_read_is_not_returned(
    open_saver, started, repo, monkeypatch
):
    """느린 checkpoint 조회 중 만료된 선택 요청을 이전 시각으로 유효하다고 판단하지 않는다."""
    state = started[2]
    current_time = datetime.now(UTC)

    class Clock:
        @staticmethod
        def now(tz):
            return current_time

    work = ActiveWork(
        user_id=state.request.user_id,
        session_id=state.request.session_id,
        activity_id=state.request.activity_id,
        request_id=state.request.request_id,
        activity_version=7,
        kind="selection",
        status="active",
        expires_at=current_time + timedelta(seconds=1),
        payload={"candidates": ["경험 A", "경험 B"]},
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")

        async def slow_read(config):
            nonlocal current_time
            current_time += timedelta(seconds=2)
            return await graph.aget_state(config)

        proxy = AsyncMock()
        proxy.aget_state.side_effect = slow_read
        monkeypatch.setattr(checkpoint_module, "datetime", Clock)
        recovery = await load(proxy, repo, started)
        assert recovery.status == "invalid"
        assert recovery.active_work == ()


@pytest.mark.asyncio
@pytest.mark.parametrize("phase", ["commit_pending", "committed", "finished"])
async def test_unfinished_tool_call_cannot_enter_commit_or_finish(started, phase):
    """도구 결과를 받지 않은 채 저장·완료 단계로 건너뛰는 상태를 거절한다."""
    state = started[2]
    assistant = AIMessage(
        content="",
        tool_calls=[{"id": "call_1", "name": "file_lookup", "args": {"action": "read"}}],
    )
    values = {
        **state.checkpoint_values(),
        "phase": phase,
        "tool_messages": messages_to_dict([assistant]),
    }
    if phase in ("commit_pending", "committed"):
        request, result = commit_state(state)
        values["commit_request"] = request.model_dump(mode="json")
        if phase == "committed":
            values["commit_result"] = result.model_dump(mode="json")
    else:
        values["final_responses"] = ["완료"]
    with pytest.raises(ValidationError, match="도구 결과"):
        AgentState.model_validate(values)


@pytest.mark.asyncio
async def test_expired_question_with_valid_draft_does_not_resume_wait(open_saver, started, repo):
    """변경안만 유효하고 질문이 만료됐다면 입력 대기로 복구하지 않는다."""
    state = started[2]
    now = datetime.now(UTC)
    common = dict(
        user_id=state.request.user_id,
        session_id=state.request.session_id,
        activity_id=state.request.activity_id,
        request_id=state.request.request_id,
        activity_version=7,
        status="active",
        payload={},
    )
    question = ActiveWork(**common, kind="question", expires_at=now - timedelta(seconds=1))
    draft = ActiveWork(**common, kind="draft", expires_at=None)
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [question.model_dump(mode="json"), draft.model_dump(mode="json")],
    }
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        recovery = await load(graph, repo, started, now=now)
        assert recovery.status == "invalid"


@pytest.mark.asyncio
async def test_read_waiting_selection_after_lease_expiry_and_hide_after_submission(
    open_saver, started, repo, clean_db, monkeypatch
):
    from features.experience_agent.agent.state import SourceEvidence
    from features.experience_agent.tools.experience_organize.contracts import (
        CandidateSourceSpan,
        ExperienceCandidate,
        SelectionSubmission,
    )
    from features.experience_agent.tools.experience_organize.selection.selection import (
        prepare_selection,
    )
    from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
        claim_waiting_selection,
        load_waiting_selection,
    )

    turn, claimed, state = started
    now = datetime.now(UTC)
    source = SourceEvidence(
        source_id="src_1", kind="file", text="처리 시간을 30% 줄였다.", location={"page": 3}
    )
    candidate = ExperienceCandidate(
        candidate_id="one",
        summary="처리 시간",
        source_refs=("src_1",),
        source_spans=(CandidateSourceSpan(source_ref="src_1", start=0, end=5, quote="처리 시간"),),
    )
    work = prepare_selection(
        request=state.request,
        activity=state.activity,
        candidates=(candidate,),
        sources=(source,),
        now=now,
        expires_at=now + timedelta(minutes=2),
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }

    async def authorized(sources):
        return sources == (source,)

    async def forbidden(sources):
        return False

    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
    await clean_db.execute(
        "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' WHERE user_id=$1 AND request_id=$2",
        int(turn.user_id),
        turn.request_id,
    )
    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        params = dict(request=state.request, activity=state.activity, verify_sources=authorized)
        event = await load_waiting_selection(graph, repo, **params)
        assert event is not None and event.selection_id == UUID(work.payload["selection_id"])
        assert (
            await load_waiting_selection(graph, repo, **{**params, "verify_sources": forbidden})
            is None
        )
        assert (
            await load_waiting_selection(
                graph,
                repo,
                **{**params, "activity": state.activity.model_copy(update={"activity_version": 8})},
            )
            is None
        )
        submission = SelectionSubmission(
            selection_id=event.selection_id,
            candidate_ids=("one",),
        )
        claimed_selection = await claim_waiting_selection(
            graph, repo, **params, submission=submission
        )
        assert claimed_selection is not None
        assert [item.text for item in claimed_selection.evidence] == ["처리 시간"]
        assert claimed_selection.evidence[0].location["source_location"] == {"page": 3}
        assert claimed_selection.context.windows[0].text == "처리 시간을 30% 줄였다."
        assert claimed_selection.context.windows[0].source_may_be_partial
        assert await load_waiting_selection(graph, repo, **params) is None
        assert await claim_waiting_selection(graph, repo, **params, submission=submission) is None
        await clean_db.execute(
            "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' WHERE user_id=$1 AND request_id=$2",
            int(turn.user_id),
            turn.request_id,
        )
        import features.experience_agent.tools.experience_organize.selection.selection_waiting as waiting_module

        class Clock:
            @classmethod
            def now(cls, tz):
                return now + timedelta(minutes=3)

        monkeypatch.setattr(waiting_module, "datetime", Clock)
        recovered = await claim_waiting_selection(graph, repo, **params, submission=submission)
        assert recovered is not None
        from features.experience_agent.agent.state import DraftState
        from features.experience_agent.tools import ToolRegistry
        from features.experience_agent.tools.contracts import ToolExecutionContext
        from features.experience_agent.tools.experience_organize.planning.planning import (
            build_selected_organize_handler,
        )

        async def planner(value):
            selected = value.sources[0]
            return {
                "status": "planned",
                "selected_candidate_ids": ["one"],
                "items": [
                    {
                        "change": {
                            "item_id": "new1",
                            "action": "update",
                            "target_id": "300",
                            "content": selected.text,
                        },
                        "candidate_ids": ["one"],
                        "source_refs": [selected.source_id],
                    }
                ],
                "coverage": [
                    {
                        "candidate_id": "one",
                        "source_ref": selected.source_id,
                        "location": selected.location,
                        "status": "confirmed",
                    }
                ],
            }

        async def policy(plan, context):
            return True

        registry = ToolRegistry(
            {"experience_organize": build_selected_organize_handler(planner, policy)}
        )
        tool_context = ToolExecutionContext(
            request=state.request,
            activity=state.activity,
            tool_call_id="resume",
            sources=recovered.evidence,
            draft=DraftState(),
        )
        result = await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": [recovered.evidence[0].source_id]},
            tool_context,
        )
        assert result.draft.items[0]["content"] == "처리 시간"
        # 체크포인트가 이미 진행됐다면 대기 지점을 다시 실행하지 않는다.
        await graph.aupdate_state(
            checkpoint_config(state.request), {"phase": "working"}, as_node="plan"
        )
        await clean_db.execute(
            "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' WHERE user_id=$1 AND request_id=$2",
            int(turn.user_id),
            turn.request_id,
        )
        assert await claim_waiting_selection(graph, repo, **params, submission=submission) is None


@pytest.mark.asyncio
@pytest.mark.parametrize("change_call", [2, 3])
async def test_selection_claim_refuses_changed_checkpoint(open_saver, started, repo, change_call):
    from features.experience_agent.agent.state import SourceEvidence
    from features.experience_agent.tools.experience_organize.contracts import (
        CandidateSourceSpan,
        ExperienceCandidate,
        SelectionSubmission,
    )
    from features.experience_agent.tools.experience_organize.selection.selection import (
        prepare_selection,
    )
    from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
        claim_waiting_selection,
        load_waiting_selection,
    )

    _, _, state = started
    now = datetime.now(UTC)
    source = SourceEvidence(
        source_id="src_1", kind="file", text="처리 시간을 30% 줄였다.", location={"page": 3}
    )
    candidate = ExperienceCandidate(
        candidate_id="one",
        summary="처리 시간",
        source_refs=("src_1",),
        source_spans=(CandidateSourceSpan(source_ref="src_1", start=0, end=5, quote="처리 시간"),),
    )
    work = prepare_selection(
        request=state.request,
        activity=state.activity,
        candidates=(candidate,),
        sources=(source,),
        now=now,
        expires_at=now + timedelta(minutes=2),
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }
    submission = SelectionSubmission(
        selection_id=UUID(work.payload["selection_id"]),
        candidate_ids=("one",),
    )

    async def allowed(sources):
        return True

    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        assert (
            await load_waiting_selection(
                graph, repo, request=state.request, activity=state.activity, verify_sources=allowed
            )
            is not None
        )

        class ChangesAfterClaim:
            def __init__(self):
                self.calls = 0

            async def aget_state(self, config):
                self.calls += 1
                if self.calls == change_call:
                    update = (
                        {
                            "sources": [
                                {**source.model_dump(mode="json"), "text": "처리 시간만 검토했다."}
                            ]
                        }
                        if change_call == 2
                        else {"phase": "working"}
                    )
                    await graph.aupdate_state(config, update, as_node="plan")
                return await graph.aget_state(config)

        assert (
            await claim_waiting_selection(
                ChangesAfterClaim(),
                repo,
                request=state.request,
                activity=state.activity,
                submission=submission,
                verify_sources=allowed,
            )
            is None
        )
        row = await repo.requests.get_request(state.request.user_id, str(state.request.request_id))
        marker = (row.input_meta or {}).get("selection_submission")
        if change_call == 2:
            assert marker is None
        else:
            assert marker["selection_id"] == str(submission.selection_id)


@pytest.mark.asyncio
async def test_submission_checks_only_selected_sources(open_saver, started, repo):
    from features.experience_agent.agent.state import SourceEvidence
    from features.experience_agent.tools.experience_organize.contracts import (
        CandidateSourceSpan,
        ExperienceCandidate,
        SelectionSubmission,
    )
    from features.experience_agent.tools.experience_organize.selection.selection import (
        prepare_selection,
    )
    from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
        claim_waiting_selection,
        load_waiting_selection,
    )

    _, _, state = started
    now = datetime.now(UTC)
    allowed = SourceEvidence(source_id="s1", kind="file", text="선택 경험", location={"page": 1})
    removed = SourceEvidence(source_id="s2", kind="file", text="다른 경험", location={"page": 2})
    candidates = tuple(
        ExperienceCandidate(
            candidate_id=cid,
            summary=src.text,
            source_refs=(src.source_id,),
            source_spans=(
                CandidateSourceSpan(
                    source_ref=src.source_id, start=0, end=len(src.text), quote=src.text
                ),
            ),
        )
        for cid, src in (("one", allowed), ("two", removed))
    )
    work = prepare_selection(
        request=state.request,
        activity=state.activity,
        candidates=candidates,
        sources=(allowed, removed),
        now=now,
        expires_at=now + timedelta(minutes=2),
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "sources": [allowed.model_dump(mode="json"), removed.model_dump(mode="json")],
        "active_work": [work.model_dump(mode="json")],
    }

    async def access_check(sources):
        return all(item.source_id != "s2" for item in sources)

    async def initially_allowed(sources):
        return True

    async with open_saver() as (_, saver):
        builder = StateGraph(AgentState)
        builder.add_node("keep", lambda _: {})
        builder.add_edge(START, "keep")
        builder.add_edge("keep", END)
        graph = builder.compile(checkpointer=saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        assert (
            await load_waiting_selection(
                graph,
                repo,
                request=state.request,
                activity=state.activity,
                verify_sources=initially_allowed,
            )
            is not None
        )
        params = dict(request=state.request, activity=state.activity, verify_sources=access_check)
        assert await load_waiting_selection(graph, repo, **params) is None
        submission = SelectionSubmission(
            selection_id=UUID(work.payload["selection_id"]),
            candidate_ids=("one",),
        )
        result = await claim_waiting_selection(graph, repo, **params, submission=submission)
        assert result is not None
        assert [item.text for item in result.evidence] == ["선택 경험"]


@pytest.mark.asyncio
async def test_retry_rejects_changed_checkpoint_with_same_selection_ids(
    open_saver, started, repo, clean_db
):
    from features.experience_agent.agent.state import SourceEvidence
    from features.experience_agent.tools.experience_organize.contracts import (
        CandidateSourceSpan,
        ExperienceCandidate,
        SelectionSubmission,
    )
    from features.experience_agent.tools.experience_organize.selection.selection import (
        prepare_selection,
    )
    from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
        claim_waiting_selection,
        load_waiting_selection,
    )

    _, _, state = started
    now = datetime.now(UTC)
    src = SourceEvidence(
        source_id="src_1", kind="file", text="처리 시간을 30% 줄였다.", location={"page": 3}
    )
    candidate = ExperienceCandidate(
        candidate_id="one",
        summary="처리 시간",
        source_refs=("src_1",),
        source_spans=(CandidateSourceSpan(source_ref="src_1", start=0, end=5, quote="처리 시간"),),
    )
    work = prepare_selection(
        request=state.request,
        activity=state.activity,
        candidates=(candidate,),
        sources=(src,),
        now=now,
        expires_at=now + timedelta(minutes=3),
    )
    submission = SelectionSubmission(
        selection_id=UUID(work.payload["selection_id"]),
        candidate_ids=("one",),
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }

    async def allowed(sources):
        return True

    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        assert (
            await load_waiting_selection(
                graph, repo, request=state.request, activity=state.activity, verify_sources=allowed
            )
            is not None
        )

        class ChangeAfterClaim:
            calls = 0

            async def aget_state(self, config):
                self.calls += 1
                if self.calls == 3:
                    changed_work = work.model_dump(mode="json")
                    changed_work["payload"]["candidates"][0]["source_spans"][0].update(
                        start=6, end=8, quote="분석"
                    )
                    changed_source = src.model_dump(mode="json")
                    changed_source["text"] = "처리 시간 분석을 시작했다."
                    await graph.aupdate_state(
                        config,
                        {"sources": [changed_source], "active_work": [changed_work]},
                        as_node="plan",
                    )
                return await graph.aget_state(config)

        params = dict(
            request=state.request,
            activity=state.activity,
            submission=submission,
            verify_sources=allowed,
        )
        assert await claim_waiting_selection(ChangeAfterClaim(), repo, **params) is None
        await clean_db.execute(
            "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' WHERE user_id=$1 AND request_id=$2",
            int(state.request.user_id),
            state.request.request_id,
        )
        recovered = await claim_waiting_selection(graph, repo, **params)
        assert recovered is None


@pytest.mark.asyncio
async def test_old_displayed_selection_is_rejected_after_checkpoint_changes(
    open_saver, started, repo
):
    from features.experience_agent.agent.state import SourceEvidence
    from features.experience_agent.tools.experience_organize.contracts import (
        CandidateSourceSpan,
        ExperienceCandidate,
        SelectionSubmission,
    )
    from features.experience_agent.tools.experience_organize.selection.selection import (
        prepare_selection,
    )
    from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
        claim_waiting_selection,
        load_waiting_selection,
    )

    _, _, state = started
    now = datetime.now(UTC)
    src = SourceEvidence(
        source_id="src_1", kind="file", text="처리 시간을 30% 줄였다.", location={"page": 3}
    )
    candidate = ExperienceCandidate(
        candidate_id="one",
        summary="처리 시간",
        source_refs=("src_1",),
        source_spans=(CandidateSourceSpan(source_ref="src_1", start=0, end=5, quote="처리 시간"),),
    )
    work = prepare_selection(
        request=state.request,
        activity=state.activity,
        candidates=(candidate,),
        sources=(src,),
        now=now,
        expires_at=now + timedelta(minutes=3),
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }

    async def allowed(sources):
        return True

    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        args = dict(request=state.request, activity=state.activity, verify_sources=allowed)
        displayed = await load_waiting_selection(graph, repo, **args)
        assert displayed is not None
        # 선택 내용과 무관한 체크포인트 변경만으로 새 ID를 요구하지 않는다.
        await graph.aupdate_state(
            checkpoint_config(state.request), {"model_calls": state.model_calls + 1}, as_node="plan"
        )
        unchanged = await load_waiting_selection(graph, repo, **args)
        assert unchanged is not None and unchanged.selection_id == displayed.selection_id
        changed_work = work.model_dump(mode="json")
        changed_work["payload"]["candidates"][0]["source_spans"][0].update(
            start=6, end=8, quote="분석"
        )
        changed_source = src.model_dump(mode="json")
        changed_source["text"] = "처리 시간 분석을 시작했다."
        await graph.aupdate_state(
            checkpoint_config(state.request),
            {"sources": [changed_source], "active_work": [changed_work]},
            as_node="plan",
        )
        submitted = SelectionSubmission(
            selection_id=displayed.selection_id,
            candidate_ids=("one",),
        )
        result = await claim_waiting_selection(graph, repo, **args, submission=submitted)
        assert result is None
        row = await repo.requests.get_request(state.request.user_id, str(state.request.request_id))
        assert "selection_submission" not in (row.input_meta or {})
        refreshed = await load_waiting_selection(graph, repo, **args)
        assert refreshed is None
        new_source = SourceEvidence.model_validate(changed_source)
        new_candidate = ExperienceCandidate.model_validate(changed_work["payload"]["candidates"][0])
        new_work = prepare_selection(
            request=state.request,
            activity=state.activity,
            candidates=(new_candidate,),
            sources=(new_source,),
            now=datetime.now(UTC),
            expires_at=now + timedelta(minutes=3),
        )
        await graph.aupdate_state(
            checkpoint_config(state.request),
            {"active_work": [new_work.model_dump(mode="json")]},
            as_node="plan",
        )
        refreshed = await load_waiting_selection(graph, repo, **args)
        assert refreshed is not None and refreshed.selection_id != displayed.selection_id
        assert await claim_waiting_selection(graph, repo, **args, submission=submitted) is None
        # 뒤늦은 이전 체크포인트가 다시 나타나도 폐기된 ID를 되살리지 않는다.
        await graph.aupdate_state(
            checkpoint_config(state.request),
            {
                "sources": [src.model_dump(mode="json")],
                "active_work": [work.model_dump(mode="json")],
            },
            as_node="plan",
        )
        assert await load_waiting_selection(graph, repo, **args) is None
        await graph.aupdate_state(
            checkpoint_config(state.request),
            {"sources": [changed_source], "active_work": [new_work.model_dump(mode="json")]},
            as_node="plan",
        )
        assert await load_waiting_selection(graph, repo, **args) is not None
        fresh_submission = SelectionSubmission(
            selection_id=refreshed.selection_id,
            candidate_ids=("one",),
        )
        accepted = await claim_waiting_selection(graph, repo, **args, submission=fresh_submission)
        assert accepted is not None and accepted.evidence[0].text == "분석"


@pytest.mark.asyncio
async def test_overlapping_unselected_candidate_does_not_claim_request(open_saver, started, repo):
    from features.experience_agent.agent.state import SourceEvidence
    from features.experience_agent.tools.experience_organize.contracts import (
        CandidateSourceSpan,
        ExperienceCandidate,
        SelectionSubmission,
    )
    from features.experience_agent.tools.experience_organize.selection.selection import (
        prepare_selection,
    )
    from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
        claim_waiting_selection,
        load_waiting_selection,
    )

    _, _, state = started
    now = datetime.now(UTC)
    source = SourceEvidence(
        source_id="src_1", kind="file", text="처리 시간을 30% 줄였다.", location={"page": 3}
    )
    first = ExperienceCandidate(
        candidate_id="one",
        summary="처리 시간",
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(source_ref=source.source_id, start=0, end=5, quote="처리 시간"),
        ),
    )
    second = ExperienceCandidate(
        candidate_id="two",
        summary="시간",
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(source_ref=source.source_id, start=3, end=5, quote="시간"),
        ),
    )
    work = prepare_selection(
        request=state.request,
        activity=state.activity,
        candidates=(first, second),
        sources=(source,),
        now=now,
        expires_at=now + timedelta(minutes=2),
    )
    values = {
        **state.checkpoint_values(),
        "phase": "awaiting_input",
        "active_work": [work.model_dump(mode="json")],
    }

    async def allowed(sources):
        return True

    async with open_saver() as (_, saver):
        graph = build_graph(saver)
        await graph.ainvoke(values, checkpoint_config(state.request), durability="sync")
        params = dict(request=state.request, activity=state.activity, verify_sources=allowed)
        event = await load_waiting_selection(graph, repo, **params)
        assert event is not None
        submission = SelectionSubmission(selection_id=event.selection_id, candidate_ids=("one",))
        assert await claim_waiting_selection(graph, repo, **params, submission=submission) is None
        row = await repo.requests.get_request(state.request.user_id, str(state.request.request_id))
        assert "selection_submission" not in (row.input_meta or {})
