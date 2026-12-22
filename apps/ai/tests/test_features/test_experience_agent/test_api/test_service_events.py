"""프로그램 설명: 채팅·선택 제출 이벤트 순서와 실행권 만료 요청 정리 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 바로 정리·선택 대기·선택 제출 이벤트 순서, 상태 조회의 선택, 만료 요청 정리, 오류 이벤트, 재전송·도구 실패·알림 실패·동시 정리·새 채팅의 이전 요청 정리 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 시간 만료 시 모든 경험 자동 선택·백그라운드 정리, 선택 결과 기록, 실행권 만료 뒤 새 채팅의 선택 닫기 [FO-252] |
| 2026.12.21 | 최진혁 | 다른 요청 실행 중 접수 안 됨(session_busy) [FO-252] |
| 2026.12.21 | 최진혁 | 선택 대기 중 중지하면 바로 종료 [FO-252] |
"""

import asyncio
from uuid import UUID, uuid4

import httpx
import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.agent.runtime import AgentRunResult, AgentRuntime
from features.experience_agent.api.events import finished_events
from features.experience_agent.api.service import ExperienceMapService
from features.experience_agent.integrations.files.failures import record_file_result
from features.experience_agent.storage.turns import TurnAttachment
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolResult
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from tests.test_features.test_experience_agent.test_agent.test_agent_commit import (
    DRAFT,
    FakeCommitter,
    run_with,
)
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selection_resume import (
    TWO,
    Organized,
)


def organize_call(repo, user_id, turn):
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

    return choose


def service_for(repo, user_id, saver, candidates, selected, responses, committer=None, **options):
    runtime = AgentRuntime(
        repo,
        MemoryMapReader(user_id),
        saver,
        model=ScriptedModel(responses),
        tools=ToolRegistry({"experience_organize": build_organize_handler(selected, candidates)}),
        committer=committer,
    )
    return ExperienceMapService(repo, runtime, **options)


def names(events):
    return [e.type + (f":{e.node}:{e.status}" if e.type == "node_status" else "") for e in events]


async def expire(repo, user_id, request_id):
    await repo.requests._pool.execute(
        "UPDATE ai_experience_request SET lease_expires_at=clock_timestamp()-interval '1 second'"
        " WHERE user_id=$1 AND request_id=$2",
        int(user_id),
        UUID(str(request_id)),
    )


@pytest.mark.asyncio
async def test_single_experience_chat_streams_steps_then_saved_result(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "검수 업무를 자동화했다.")
    events = []

    async def emit(event):
        events.append(event)

    async with open_saver() as (_, saver):
        service = service_for(
            repo,
            user_id,
            saver,
            Candidates("검수 업무를 자동화했다."),
            Organized(),
            [organize_call(repo, user_id, turn), AIMessage(content="담당업무에 정리했어요.")],
            FakeCommitter(),
        )
        result = await service.run_chat(turn, emit)
    assert result.status == "completed"
    assert names(events) == [
        "processing_started",
        "node_status:agent:running",
        "node_status:agent:completed",
        "node_status:experience_organize:running",
        "node_status:experience_organize:completed",
        "node_status:agent:running",
        "node_status:agent:completed",
        "node_status:commit:running",
        "node_status:commit:completed",
        "commit_result",
        "message_complete",
        "processing_complete",
    ]
    assert events[1].phrase == "요청 내용을 살펴보고 있어요." and events[2].phrase is None
    done = events[-2].message
    assert (
        done.committed and done.map_version == 43 and done.ai_response == "담당업무에 정리했어요."
    )
    assert events[-1].status == "completed"


@pytest.mark.asyncio
async def test_unknown_commit_preserves_failed_attachment(open_saver, repo, user_id):
    attachment_id = uuid4()
    turn = (await new_turn(repo, user_id, "경험을 정리해줘")).model_copy(
        update={
            "attachments": (
                TurnAttachment(
                    attachment_id=attachment_id, filename="경험.txt", content_type="text/plain"
                ),
            ),
        }
    )

    async def organize(args, context):
        record_file_result(attachment_id, failed=True)
        return ToolResult(data={"status": "planned"}, draft=DRAFT)

    async def emit(event):
        pass

    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel(
                [organize_call(repo, user_id, turn), AIMessage(content="정리했어요.")]
            ),
            tools=ToolRegistry({"experience_organize": organize}),
            committer=FakeCommitter(commit=httpx.ReadTimeout("응답 유실"), found=False),
        )
        result = await ExperienceMapService(repo, runtime).run_chat(turn, emit)
    assert result.status == "blocked" and result.code == "commit_check_required"
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    assert row.input_meta["failed_attachment_ids"] == [str(attachment_id)]


@pytest.mark.asyncio
async def test_two_experiences_wait_then_submission_streams_and_state_shows_choice(
    open_saver, repo, user_id
):
    turn = await new_turn(repo, user_id, TWO)
    events, later = [], []

    async def emit(event):
        events.append(event)

    async def emit_later(event):
        later.append(event)

    selected = Organized()
    candidates = Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")
    async with open_saver() as (_, saver):
        first = service_for(
            repo, user_id, saver, candidates, selected, [organize_call(repo, user_id, turn)]
        )
        await first.run_chat(turn, emit)
        assert names(events)[-2:] == ["experience_selection_required", "processing_complete"]
        choice = events[-2]
        assert events[-1].status == "running"
        assert [c.summary for c in choice.candidates] == [
            "결제 오류를 해결했다.",
            "검수 업무를 자동화했다.",
        ]

        # 새로고침: 대기 중 실행권이 만료돼도 요청을 닫지 않고 선택을 다시 보여준다.
        await expire(repo, user_id, turn.request_id)
        state = await first.get_session_state(user_id, str(turn.session_id))
        assert state.status == "running" and state.selection.selection_id == choice.selection_id
        detail = await first.get_request_state(user_id, str(turn.session_id), str(turn.request_id))
        assert detail.selection.selection_id == choice.selection_id

        committer = FakeCommitter()
        second = service_for(
            repo,
            user_id,
            saver,
            candidates,
            selected,
            [AIMessage(content="검수 자동화를 정리했어요.")],
            committer,
        )
        result = await second.submit_selection(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            SelectionSubmission(
                selection_id=choice.selection_id,
                candidate_ids=(choice.candidates[1].candidate_id,),
            ),
            emit_later,
        )
    assert result.status == "completed", result.code
    detail = await second.get_request_state(user_id, str(turn.session_id), str(turn.request_id))
    picked = choice.candidates[1].candidate_id
    assert detail.selection_result.selected_candidate_ids == (picked,)
    assert not detail.selection_result.auto_selected
    assert len(detail.selection_result.candidates) == 2
    assert names(later) == [
        "processing_started",
        "node_status:experience_organize:running",
        "node_status:experience_organize:completed",
        "node_status:agent:running",
        "node_status:agent:completed",
        "node_status:commit:running",
        "node_status:commit:completed",
        "commit_result",
        "message_complete",
        "processing_complete",
    ]
    assert len(committer.sent) == 1


@pytest.mark.asyncio
async def test_overlapping_choice_streams_reason_and_keeps_waiting(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, TWO)
    events = []

    async def emit(event):
        events.append(event)

    async with open_saver() as (_, saver):
        service = service_for(
            repo,
            user_id,
            saver,
            Candidates("결제 오류를 해결했다. 검수 업무를 자동화했다.", "검수 업무를 자동화했다."),
            Organized(),
            [organize_call(repo, user_id, turn)],
        )
        await service.run_chat(turn, emit)
        choice = events[-2]
        events.clear()
        await service.submit_selection(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            SelectionSubmission(
                selection_id=choice.selection_id,
                candidate_ids=(choice.candidates[1].candidate_id,),
            ),
            emit,
        )
    error = events[1].error
    assert error.code == "selection_overlap"
    assert error.details == {"candidate_ids": [choice.candidates[0].candidate_id]}
    assert events[-1].status == "running"


@pytest.mark.asyncio
async def test_expired_request_after_lost_commit_response_is_settled_by_checking(
    open_saver, repo, user_id
):
    committer = FakeCommitter(commit=httpx.ReadTimeout("유실"), found=RuntimeError("조회 실패"))
    turn, result = await run_with(repo, user_id, open_saver, committer)
    assert result.code == "commit_check_required"
    await expire(repo, user_id, turn.request_id)

    later = FakeCommitter(found=True)
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([]), committer=later
        )
        state = await ExperienceMapService(repo, runtime).get_request_state(
            user_id, str(turn.session_id), str(turn.request_id)
        )
    assert state.status == "completed" and state.result.map_version == 43
    assert later.sent == [] and later.checked == [str(turn.request_id)]


@pytest.mark.asyncio
async def test_expired_request_stopped_mid_run_is_closed_as_interrupted(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "검수 업무를 자동화했다.")
    async with open_saver() as (_, saver):
        stopped = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([organize_call(repo, user_id, turn)]),
            tools=ToolRegistry({}),
        )

        # 첫 모델 호출 뒤 서버가 멈춘 상황: 실행 중 checkpoint만 남는다.
        async def crash(*args, **kwargs):
            raise RuntimeError("server stopped")

        stopped._fail = crash
        original = stopped.graph.ainvoke
        calls = []

        async def once(*args, **kwargs):
            if calls:
                raise RuntimeError("server stopped")
            calls.append(1)
            return await original(*args, **kwargs)

        stopped.graph.ainvoke = once
        with pytest.raises(RuntimeError):
            await stopped.run(turn)
        await expire(repo, user_id, turn.request_id)
        runtime = AgentRuntime(repo, MemoryMapReader(user_id), saver, model=ScriptedModel([]))
        state = await ExperienceMapService(repo, runtime).get_session_state(
            user_id, str(turn.session_id)
        )
    assert state.status == "failed"
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    assert row.error["code"] == "execution_interrupted"


@pytest.mark.asyncio
async def test_expired_choice_selects_every_experience_and_finishes_in_background(
    open_saver, repo, user_id, monkeypatch
):
    from datetime import datetime, timedelta

    from features.experience_agent.agent import context as context_module
    from features.experience_agent.agent import runtime as runtime_module
    from features.experience_agent.tools.experience_organize.selection import (
        selection_waiting as waiting_module,
    )

    turn = await new_turn(repo, user_id, TWO)
    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        service = service_for(
            repo,
            user_id,
            saver,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            Organized(),
            [organize_call(repo, user_id, turn), AIMessage(content="두 경험을 정리했어요.")],
            committer,
            settle_wait_seconds=0,
        )

        async def ignore(event):
            pass

        await service.run_chat(turn, ignore)
        await expire(repo, user_id, turn.request_id)

        class Later(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime.now(tz) + timedelta(hours=1)

        # 선택 시간을 읽는 모든 모듈에 같은 시각을 적용한다(일부만 바꾸면 결과가 타이밍에 좌우됨).
        for module in (context_module, runtime_module, waiting_module):
            monkeypatch.setattr(module, "datetime", Later)
        # 정리를 기다리지 않는 조회: 진행 중으로 답하고 정리는 백그라운드에서 계속한다.
        state = await service.get_session_state(user_id, str(turn.session_id))
        assert state.status == "running" and state.selection is None
        await asyncio.gather(*service._background)
        detail = await service.get_request_state(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        history = await service.get_messages(user_id, str(turn.session_id), cursor=None, limit=10)
    assert detail.status == "completed", detail.error
    assert len(committer.sent) == 1
    record = detail.selection_result
    assert record.auto_selected
    assert set(record.selected_candidate_ids) == {c.candidate_id for c in record.candidates}
    assert len(record.candidates) == 2
    assert history.messages[-1].selection == record
    assert history.messages[-1].ai_responses == ["두 경험을 정리했어요."]


def test_failed_and_refused_results_become_error_then_end_events():
    from features.experience_agent.storage.models import RequestRow

    row = RequestRow(
        user_id="1",
        session_id="s",
        request_id="r",
        request_hash="h",
        status="failed",
        error={"code": "commit_conflict", "message": "다시 요청해주세요."},
    )
    failed = finished_events(
        AgentRunResult("failed", row, None, code="commit_conflict"), request_id="r", session_id="s"
    )
    assert [e.type for e in failed] == ["error", "processing_complete"]
    assert failed[0].error.message == "다시 요청해주세요." and failed[1].status == "failed"
    # 다른 요청이 실행 중이라 이 요청은 접수되지 않음: 다시 보낼 수 있게 failed로 끝낸다.
    busy = finished_events(AgentRunResult("running"), request_id="r", session_id="s")
    assert busy[0].error.code == "session_busy" and busy[1].status == "failed"
    assert "details" not in busy[0].model_dump()
    same = finished_events(AgentRunResult("running", row), request_id="r", session_id="s")
    assert same[0].error.code == "request_in_progress"


@pytest.mark.asyncio
async def test_resending_finished_chat_replays_saved_events_without_running(
    open_saver, repo, user_id
):
    turn = await new_turn(repo, user_id, "검수 업무를 자동화했다.")
    first, again = [], []

    async def emit(event):
        first.append(event)

    async def emit_again(event):
        again.append(event)

    async with open_saver() as (_, saver):
        service = service_for(
            repo,
            user_id,
            saver,
            Candidates("검수 업무를 자동화했다."),
            Organized(),
            [organize_call(repo, user_id, turn), AIMessage(content="담당업무에 정리했어요.")],
            FakeCommitter(),
        )
        await service.run_chat(turn, emit)
        committer = FakeCommitter()
        replay = service_for(repo, user_id, saver, Candidates(), Organized(), [], committer)
        result = await replay.run_chat(turn, emit_again)
    assert result.status == "replay" and committer.sent == []
    assert names(again) == [
        "processing_started",
        "commit_result",
        "message_complete",
        "processing_complete",
    ]
    assert again[1].result == first[-3].result and again[2].message == first[-2].message


@pytest.mark.asyncio
async def test_resending_chat_while_waiting_shows_same_choice(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, TWO)
    events, again = [], []

    async def emit(event):
        events.append(event)

    async def emit_again(event):
        again.append(event)

    candidates = Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")
    async with open_saver() as (_, saver):
        await service_for(
            repo, user_id, saver, candidates, Organized(), [organize_call(repo, user_id, turn)]
        ).run_chat(turn, emit)
        await service_for(repo, user_id, saver, candidates, Organized(), []).run_chat(
            turn, emit_again
        )
    assert names(again) == [
        "processing_started",
        "experience_selection_required",
        "processing_complete",
    ]
    assert again[1].selection_id == events[-2].selection_id


@pytest.mark.asyncio
async def test_failed_tool_step_is_reported_and_agent_continues(open_saver, repo, user_id):
    from features.experience_agent.tools.contracts import ToolDispatchError

    turn = await new_turn(repo, user_id, "검수 업무를 자동화했다.")
    events = []

    async def emit(event):
        events.append(event)

    async with open_saver() as (_, saver):
        service = service_for(
            repo,
            user_id,
            saver,
            Candidates(),
            Organized(),
            [organize_call(repo, user_id, turn), AIMessage(content="내용을 조금 더 알려주세요.")],
        )

        async def broken(args, context):
            raise ToolDispatchError("candidate_extraction_failed", "실패")

        service.runtime.tools = ToolRegistry({"experience_organize": broken})
        result = await service.run_chat(turn, emit)
    assert result.status == "completed"
    assert "node_status:experience_organize:failed" in names(events)
    assert names(events)[-2:] == ["message_complete", "processing_complete"]
    assert events[-2].message.committed is False


@pytest.mark.asyncio
async def test_broken_event_delivery_does_not_stop_saving(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "검수 업무를 자동화했다.")
    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel(
                [organize_call(repo, user_id, turn), AIMessage(content="정리했어요.")]
            ),
            tools=ToolRegistry(
                {
                    "experience_organize": build_organize_handler(
                        Organized(), Candidates("검수 업무를 자동화했다.")
                    )
                }
            ),
            committer=committer,
        )

        async def disconnected(name, status):
            raise ConnectionError("화면 연결 끊김")

        result = await runtime.run(turn, progress=disconnected)
    assert result.status == "completed" and len(committer.sent) == 1


@pytest.mark.asyncio
async def test_two_state_reads_settle_expired_request_only_once(open_saver, repo, user_id):
    import asyncio

    committer = FakeCommitter(commit=httpx.ReadTimeout("유실"), found=RuntimeError("조회 실패"))
    turn, _ = await run_with(repo, user_id, open_saver, committer)
    await expire(repo, user_id, turn.request_id)
    later = FakeCommitter(found=True)
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([]), committer=later
        )
        results = await asyncio.gather(
            runtime.settle_expired(user_id, str(turn.request_id)),
            runtime.settle_expired(user_id, str(turn.request_id)),
        )
    assert sorted(r is None for r in results) == [False, True]
    assert later.checked == [str(turn.request_id)]


@pytest.mark.asyncio
async def test_new_chat_closes_waiting_choice_instead_of_being_blocked(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, TWO)
    events = []

    async def emit(event):
        events.append(event)

    candidates = Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")
    async with open_saver() as (_, saver):
        await service_for(
            repo, user_id, saver, candidates, Organized(), [organize_call(repo, user_id, turn)]
        ).run_chat(turn, emit)
        choice = events[-2]
        events.clear()
        nxt = await new_turn(repo, user_id, "오늘 뭐 정리하면 좋을까?")
        service = service_for(
            repo, user_id, saver, candidates, Organized(), [AIMessage(content="알려주세요.")]
        )
        result = await service.run_chat(nxt, emit)
        assert result.status == "completed"
        old = await repo.requests.get_request(user_id, str(turn.request_id))
        assert old.status == "failed" and old.error["code"] == "selection_abandoned"
        # 닫힌 선택은 더 제출할 수 없다.
        late = await service.submit_selection(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            SelectionSubmission(
                selection_id=choice.selection_id,
                candidate_ids=(choice.candidates[0].candidate_id,),
            ),
            emit,
        )
        assert late.code == "selection_unavailable"


@pytest.mark.asyncio
async def test_stop_while_choosing_closes_request_right_away(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, TWO)
    events = []

    async def emit(event):
        events.append(event)

    candidates = Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")
    async with open_saver() as (_, saver):
        service = service_for(
            repo, user_id, saver, candidates, Organized(), [organize_call(repo, user_id, turn)]
        )
        await service.run_chat(turn, emit)
        choice = events[-2]
        assert choice.type == "experience_selection_required"
        await service.cancel_request(user_id, str(turn.session_id), str(turn.request_id))
        # 대기 시간을 기다리지 않고 바로 끝나 편집 제한이 풀린다.
        row = await repo.requests.get_request(user_id, str(turn.request_id))
        assert row.status == "failed" and row.error["code"] == "cancelled"
        state = await service.get_session_state(user_id, str(turn.session_id))
        assert state.selection is None
        late = await service.submit_selection(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            SelectionSubmission(
                selection_id=choice.selection_id,
                candidate_ids=(choice.candidates[0].candidate_id,),
            ),
            emit,
        )
        assert late.code == "selection_unavailable"


@pytest.mark.asyncio
async def test_new_chat_after_server_stop_is_not_blocked(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, "검수 업무를 자동화했다.")
    async with open_saver() as (_, saver):
        stopped = AgentRuntime(
            repo, MemoryMapReader(user_id), saver, model=ScriptedModel([]), tools=ToolRegistry({})
        )

        async def crash(*args, **kwargs):
            raise RuntimeError("server stopped")

        stopped._fail = crash
        stopped.graph.ainvoke = crash
        with pytest.raises(RuntimeError):
            await stopped.run(turn)
        await expire(repo, user_id, turn.request_id)
        nxt = await new_turn(repo, user_id, "안녕")
        service = service_for(
            repo, user_id, saver, Candidates(), Organized(), [AIMessage(content="안녕하세요.")]
        )

        async def ignore(event):
            pass

        result = await service.run_chat(nxt, ignore)
    assert result.status == "completed"
    old = await repo.requests.get_request(user_id, str(turn.request_id))
    assert old.error["code"] == "execution_interrupted"


@pytest.mark.asyncio
async def test_new_chat_closes_choice_even_after_waiting_lease_expired(open_saver, repo, user_id):
    turn = await new_turn(repo, user_id, TWO)
    candidates = Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")

    async def ignore(event):
        pass

    async with open_saver() as (_, saver):
        await service_for(
            repo, user_id, saver, candidates, Organized(), [organize_call(repo, user_id, turn)]
        ).run_chat(turn, ignore)
        # 선택은 30분 유효하지만 실행권(5분)은 이미 만료된 상황
        await expire(repo, user_id, turn.request_id)
        nxt = await new_turn(repo, user_id, "다른 이야기 할게")
        result = await service_for(
            repo, user_id, saver, candidates, Organized(), [AIMessage(content="네.")]
        ).run_chat(nxt, ignore)
    assert result.status == "completed"
    old = await repo.requests.get_request(user_id, str(turn.request_id))
    assert old.status == "failed" and old.error["code"] == "selection_abandoned"
    history_selection = old.input_meta.get("selection_result") if old.input_meta else None
    assert history_selection is None
