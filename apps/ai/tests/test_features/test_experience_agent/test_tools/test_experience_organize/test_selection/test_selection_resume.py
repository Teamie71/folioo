"""프로그램 설명: 경험 선택 제출 뒤 실행 이어가기 검증

작성자: 최진혁
최초 작성일: 2026.12.21
"""

from uuid import NAMESPACE_URL, uuid5

import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.integrations.contracts import CommitResult
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.stage_category import stage_category_create
from features.experience_agent.tools.contracts import ToolDispatchError, ToolResult
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from features.experience_agent.tools.experience_organize.planning.map_policy import MapPolicy
from features.experience_agent.tools.experience_organize.planning.planner import TwoStepPlanner
from features.experience_agent.tools.experience_organize.planning.planning import (
    _bundle_notes,
    build_selected_organize_handler,
)
from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
    load_waiting_selection,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    NOTES_KEY,
    _attach_notes,
)
from tests.test_features.test_experience_agent.test_agent.test_agent_commit import (
    DRAFT,
    FakeCommitter,
)
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    row,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_planning.test_experience_planner import (
    FakeCatalog,
    FakeModel,
)

TWO = "결제 오류를 해결했다. 검수 업무를 자동화했다."
# 선택 전에 모델이 쓴 지시. 실제로도 찾은 경험을 모두 적는다.
BOTH = "결제 오류 해결과 검수 자동화를 모두 정리해줘"


async def allow(sources):
    return True


class Organized:
    """선택 원문 정리 대역. 받은 지시와 원문을 기록하고 변경안을 돌려준다."""

    def __init__(self):
        self.calls = []
        self.instructions = []

    async def __call__(self, args, context):
        by_id = {source.source_id: source for source in context.sources}
        self.calls.append([by_id[ref] for ref in args.source_refs])
        self.instructions.append(args.instruction)
        return ToolResult(data={"status": "planned"}, draft=DRAFT)


def runtime(repo, user_id, saver, tools, responses, committer=None):
    return AgentRuntime(
        repo,
        MemoryMapReader(user_id),
        saver,
        model=ScriptedModel(responses),
        tools=tools,
        committer=committer,
    )


async def wait_for_choice(repo, user_id, saver, text, candidates, selected):
    """정리 요청을 선택 대기까지 실행하고 화면에 보여줄 선택을 읽는다."""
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
                    "args": {
                        "instruction": BOTH,
                        "source_refs": [f"message:{message.id}"],
                    },
                }
            ],
        )

    tools = ToolRegistry({"experience_organize": build_organize_handler(selected, candidates)})
    first = await runtime(repo, user_id, saver, tools, [choose]).run(turn)
    assert first.status == "awaiting_input"
    event = await load_waiting_selection(
        build_graph(saver),
        repo,
        request=first.state.request,
        activity=first.state.activity,
        verify_sources=allow,
    )
    assert event is not None
    return turn, tools, event


def build_graph(saver):
    from features.experience_agent.agent.graph import build_agent_graph

    return build_agent_graph(saver)


@pytest.mark.asyncio
async def test_submitted_choice_organizes_only_chosen_experience_and_saves(
    open_saver, repo, user_id
):
    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            selected,
        )
        chosen = event.candidates[1].candidate_id
        committer = FakeCommitter()
        resumed = runtime(
            repo, user_id, saver, tools, [AIMessage(content="검수 자동화를 정리했어요.")], committer
        )
        result = await resumed.submit_selection(
            turn,
            SelectionSubmission(selection_id=event.selection_id, candidate_ids=(chosen,)),
            verify_sources=allow,
        )
        assert result.status == "completed", result.code
        assert result.request.committed_version == 43
        assert len(committer.sent) == 1
        # 고른 경험의 인용만 정리 대상이 된다.
        (sources,) = selected.calls
        assert [s.text for s in sources] == ["검수 업무를 자동화했다."]
        assert all(s.location["candidate_id"] == chosen for s in sources)
        # 모델 호출 없이 서버가 정리 호출을 남기고, 모델은 결과 안내 한 번만 한다.
        assert len(resumed._model.calls) == 1
        # 고르지 않은 경험은 이어서 정리하는 지시와 주변 원문에도 들어가지 않는다.
        (instruction,) = selected.instructions
        assert "검수 업무를 자동화했다." in instruction and "결제" not in instruction
        picked = [s for s in result.state.sources if s.location.get("candidate_id")]
        assert picked and not any("결제" in s.text for s in picked)
        assert not [w for w in result.state.active_work if w.kind == "selection"]

        # 같은 제출을 다시 보내도 다시 실행하지 않는다.
        again = await resumed.submit_selection(
            turn,
            SelectionSubmission(selection_id=event.selection_id, candidate_ids=(chosen,)),
            verify_sources=allow,
        )
        assert again.status == "blocked" and again.code == "selection_unavailable"
        assert len(committer.sent) == 1


@pytest.mark.asyncio
async def test_claimed_choice_survives_worker_interruption(open_saver, repo, clean_db, user_id):
    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            selected,
        )
        chosen = event.candidates[1].candidate_id
        interrupted = runtime(repo, user_id, saver, tools, [])

        async def crash(*args, **kwargs):
            raise RuntimeError("worker stopped after accepting selection")

        interrupted._continue_selection = crash
        with pytest.raises(RuntimeError):
            await interrupted.submit_selection(
                turn,
                SelectionSubmission(selection_id=event.selection_id, candidate_ids=(chosen,)),
                verify_sources=allow,
            )
        await clean_db.execute(
            "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' "
            "WHERE user_id=$1 AND request_id=$2",
            int(user_id),
            turn.request_id,
        )
        committer = FakeCommitter()
        recovered = await runtime(
            repo, user_id, saver, tools, [AIMessage(content="정리했어요.")], committer
        ).settle_expired(user_id, str(turn.request_id))
        assert recovered.status == "completed", recovered.code
        assert len(committer.sent) == 1
        assert [[s.text for s in call] for call in selected.calls] == [["검수 업무를 자동화했다."]]


@pytest.mark.asyncio
async def test_choice_sharing_a_sentence_with_unchosen_experience_explains_why(
    open_saver, repo, user_id
):
    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다. 검수 업무를 자동화했다.", "검수 업무를 자동화했다."),
            selected,
        )
        first, second = (c.candidate_id for c in event.candidates)
        result = await runtime(repo, user_id, saver, tools, []).submit_selection(
            turn,
            SelectionSubmission(selection_id=event.selection_id, candidate_ids=(second,)),
            verify_sources=allow,
        )
        assert result.status == "blocked" and result.code == "selection_overlap"
        assert result.detail == {"candidate_ids": [first]}
        assert selected.calls == []
        # 요청은 그대로 선택을 기다린다.
        request = await repo.requests.get_request(user_id, str(turn.request_id))
        assert request.status == "running"
        assert "selection_submission" not in (request.input_meta or {})


@pytest.mark.asyncio
async def test_wrong_selection_id_is_not_claimed(open_saver, repo, user_id):
    from uuid import uuid4

    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            selected,
        )
        result = await runtime(repo, user_id, saver, tools, []).submit_selection(
            turn,
            SelectionSubmission(
                selection_id=uuid4(), candidate_ids=(event.candidates[0].candidate_id,)
            ),
            verify_sources=allow,
        )
        assert result.code == "selection_unavailable" and selected.calls == []


def test_bundle_notes_ride_on_first_quote_and_reach_planner():
    def quote(source_id, candidate_id):
        return SourceEvidence(
            source_id=source_id,
            kind="message",
            text="문장",
            location={"candidate_id": candidate_id, "selection_id": "s", "role": "quote"},
        )

    notes = [{"candidate_id": "a", "source_ref": "m", "reason": "context_not_loaded"}]
    sources = _attach_notes((quote("q1", "a"), quote("q2", "a"), quote("q3", "b")), notes)
    assert [NOTES_KEY in s.location for s in sources] == [True, False, False]
    assert _bundle_notes(list(sources)) == notes


@pytest.mark.asyncio
async def test_choosing_both_overlapping_experiences_is_allowed(open_saver, repo, user_id):
    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다. 검수 업무를 자동화했다.", "검수 업무를 자동화했다."),
            selected,
        )
        ids = tuple(c.candidate_id for c in event.candidates)
        result = await runtime(
            repo, user_id, saver, tools, [AIMessage(content="정리했어요.")], FakeCommitter()
        ).submit_selection(
            turn,
            SelectionSubmission(selection_id=event.selection_id, candidate_ids=ids),
            verify_sources=allow,
        )
        assert result.status == "completed", result.code
        assert {s.location["candidate_id"] for s in selected.calls[0]} == set(ids)
        # 모두 골랐으면 사용자의 요청이 담긴 처음 지시를 그대로 쓴다.
        assert selected.instructions == [BOTH]


@pytest.mark.asyncio
async def test_lost_source_access_or_expired_choice_is_not_claimed(
    open_saver, repo, user_id, monkeypatch
):
    from datetime import datetime, timedelta

    from features.experience_agent.tools.experience_organize.selection import selection_waiting

    async def deny(sources):
        return False

    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            selected,
        )
        submission = SelectionSubmission(
            selection_id=event.selection_id, candidate_ids=(event.candidates[0].candidate_id,)
        )
        denied = await runtime(repo, user_id, saver, tools, []).submit_selection(
            turn, submission, verify_sources=deny
        )
        assert denied.code == "selection_unavailable"

        class Later(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime.now(tz) + timedelta(hours=1)

        monkeypatch.setattr(selection_waiting, "datetime", Later)
        expired = await runtime(repo, user_id, saver, tools, []).submit_selection(
            turn, submission, verify_sources=allow
        )
        assert expired.code == "selection_unavailable"
        assert selected.calls == []
        request = await repo.requests.get_request(user_id, str(turn.request_id))
        assert "selection_submission" not in (request.input_meta or {})


@pytest.mark.asyncio
async def test_stop_after_choice_is_recorded_resumes_without_asking_again(
    open_saver, repo, user_id, monkeypatch
):
    from uuid import UUID

    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            selected,
        )
        chosen = event.candidates[0].candidate_id
        stopped = runtime(repo, user_id, saver, tools, [])

        async def crash(*args, **kwargs):
            raise RuntimeError("server stopped")

        # 선택 반영을 checkpoint에 남긴 직후 서버가 멈춘 상황
        monkeypatch.setattr(stopped, "_drive", crash)
        monkeypatch.setattr(stopped, "_fail", crash)
        with pytest.raises(RuntimeError):
            await stopped.submit_selection(
                turn,
                SelectionSubmission(selection_id=event.selection_id, candidate_ids=(chosen,)),
                verify_sources=allow,
            )
        assert selected.calls == []
        row = await repo.requests.get_request(user_id, str(turn.request_id))

        # 같은 선택을 다시 보내도 처음부터 실행하지 않는다.
        again = await runtime(repo, user_id, saver, tools, []).submit_selection(
            turn,
            SelectionSubmission(selection_id=event.selection_id, candidate_ids=(chosen,)),
            verify_sources=allow,
        )
        assert again.code == "selection_unavailable"

        # 실행권을 가진 쪽의 복구는 기록된 정리 호출부터 이어간다.
        committer = FakeCommitter()
        recovered = runtime(
            repo, user_id, saver, tools, [AIMessage(content="정리했어요.")], committer
        )
        result = await recovered.resume(turn, owner_token=UUID(row.owner_token))
        assert result.status == "completed", result.code
        assert [s.location["candidate_id"] for s in selected.calls[0]] == [chosen]
        assert len(committer.sent) == 1


@pytest.mark.asyncio
async def test_finished_or_cancelled_request_does_not_report_overlap(open_saver, repo, user_id):
    selected = Organized()
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다. 검수 업무를 자동화했다.", "검수 업무를 자동화했다."),
            selected,
        )
        await repo.requests.request_cancellation(user_id, str(turn.request_id))
        result = await runtime(repo, user_id, saver, tools, []).submit_selection(
            turn,
            SelectionSubmission(
                selection_id=event.selection_id, candidate_ids=(event.candidates[1].candidate_id,)
            ),
            verify_sources=allow,
        )
        assert result.code == "selection_unavailable" and selected.calls == []


@pytest.mark.asyncio
@pytest.mark.parametrize("wrong_source", [False, True])
async def test_user_category_target_survives_selection_and_saves_child(
    open_saver, repo, user_id, wrong_source
):
    text = "협업 경험 카테고리를 만들고 그 아래에 정리해줘. 결제 오류를 해결했다. 검수 업무를 자동화했다."
    turn = await new_turn(repo, user_id, text)
    category_id = "be_" + uuid5(NAMESPACE_URL, f"{turn.request_id}:category").hex

    class MapReader(MemoryMapReader):
        async def get_activity_snapshot(self, user_id, activity_id):
            assert (user_id, activity_id) == (self.activity.user_id, self.activity.activity_id)
            return CurrentActivitySnapshot(
                self.activity,
                (
                    row("200", "1", 2, "EXPERIENCE", self.activity.name),
                    row("201", "200", 3, "SECTION_TASK"),
                ),
            )

    reader = MapReader(user_id)

    async def create_category(args, context):
        snapshot = await reader.get_activity_snapshot(
            context.request.user_id, context.request.activity_id
        )
        return stage_category_create(args, context, snapshot)

    def assign(payload):
        experience = payload["experiences"][-1]
        assert payload["target_category"]["item_id"] == category_id
        facts = [
            {
                "fact_id": "f1",
                "candidate_id": experience["candidate_id"],
                "statement": "검수 업무 자동화",
                "source_refs": [experience["quotes"][0]["source_ref"]],
            }
        ]
        if wrong_source:
            facts.append(
                {
                    "fact_id": "f2",
                    "candidate_id": payload["experiences"][0]["candidate_id"],
                    "statement": "결제 오류 해결",
                    "source_refs": [experience["quotes"][0]["source_ref"]],
                }
            )
        return {
            "status": "ok",
            "facts": facts,
            "unused": [
                {
                    "candidate_id": item["candidate_id"],
                    "source_ref": source["source_ref"],
                    "reason": "별도 맥락",
                }
                for item in payload["experiences"]
                for source in item["context"]
            ],
        }

    def write(payload):
        assert payload["target_category"]["item_id"] == category_id
        return {"items": [{"action": "add", "content": "검수 업무 자동화", "fact_ids": ["f1"]}]}

    policy = MapPolicy(reader, FakeCatalog())
    selected = build_selected_organize_handler(
        TwoStepPlanner(FakeModel(assign, write), policy),
        policy,
        existing_contents=policy.existing_contents,
    )
    organizer = build_organize_handler(
        selected, Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")
    )
    tools = ToolRegistry({"block_edit": create_category, "experience_organize": organizer})

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "category",
                    "name": "block_edit",
                    "args": {
                        "action": "create_category",
                        "parent_id": "200",
                        "content": "협업 경험",
                        "explicit_request": {"message_id": str(message.id), "quote": text},
                    },
                },
                {
                    "id": "organize",
                    "name": "experience_organize",
                    "args": {
                        "instruction": "협업 경험 아래에 정리",
                        "source_refs": [f"message:{message.id}"],
                        "target_category_item_id": category_id,
                    },
                },
            ],
        )

    class Committer:
        def __init__(self):
            self.sent = []

        async def commit(self, **kwargs):
            self.sent.append(kwargs)
            return CommitResult(
                request_id=kwargs["request_id"],
                previous_version=42,
                map_version=43,
                activity_id="200",
                previous_activity_version=7,
                activity_version=8,
                revert_to_version=42,
                can_revert=True,
                applied=[
                    {
                        "item_id": item.item_id,
                        "block_id": str(900 + i),
                        "path": "인턴",
                        "action": "add",
                    }
                    for i, item in enumerate(kwargs["items"])
                ],
            )

    committer = Committer()
    async with open_saver() as (_, saver):
        first = await AgentRuntime(
            repo, reader, saver, model=ScriptedModel([choose]), tools=tools
        ).run(turn)
        assert first.status == "awaiting_input", first.code
        event = await load_waiting_selection(
            build_graph(saver),
            repo,
            request=first.state.request,
            activity=first.state.activity,
            verify_sources=allow,
        )
        assert event is not None
        result = await AgentRuntime(
            repo,
            reader,
            saver,
            # 정리에 실패하면 답을 한 번 돌려보낸 뒤에도 일부만 저장하지 않는다.
            model=ScriptedModel([AIMessage(content="정리했어요.")] * (2 if wrong_source else 1)),
            tools=tools,
            committer=committer,
        ).submit_selection(
            turn,
            SelectionSubmission(
                selection_id=event.selection_id,
                candidate_ids=tuple(c.candidate_id for c in event.candidates)
                if wrong_source
                else (event.candidates[1].candidate_id,),
            ),
            verify_sources=allow,
        )
    if wrong_source:
        assert result.status == "failed" and result.code == "category_content_incomplete"
        assert result.request.committed_version is None and committer.sent == []
        return
    assert result.status == "completed", result.code
    assert len(committer.sent) == 1
    category, child = committer.sent[0]["items"]
    assert category.item_id == category_id and category.content == "협업 경험"
    assert child.parent_item_id == category_id and child.content == "검수 업무 자동화"
    assert result.request.committed_version == 43


@pytest.mark.parametrize("retry", [False, True])
@pytest.mark.parametrize("raises", [False, True])
@pytest.mark.asyncio
async def test_failed_category_content_is_not_partially_saved(
    open_saver, repo, user_id, retry, raises
):
    text = "협업 경험 카테고리를 만들고 그 아래에 검수 자동화 경험을 정리해줘"
    turn = await new_turn(repo, user_id, text)
    category_id = "be_" + uuid5(NAMESPACE_URL, f"{turn.request_id}:category").hex
    reader = MemoryMapReader(user_id)

    async def create_category(args, context):
        snapshot = CurrentActivitySnapshot(
            context.activity,
            (
                row("200", "1", 2, "EXPERIENCE", context.activity.name),
                row("201", "200", 3, "SECTION_TASK"),
            ),
        )
        return stage_category_create(args, context, snapshot)

    attempts = []

    async def organize(args, context):
        attempts.append(args.target_category_item_id)
        if len(attempts) == 1:
            if raises:
                raise ToolDispatchError("invalid_plan", "내용을 확인해 주세요.")
            return ToolResult(data={"plan": {"status": "failed"}})
        child = {
            "item_id": "child",
            "action": "add",
            "parent_item_id": category_id,
            "content": "검수 자동화",
        }
        draft = context.draft.model_copy(
            update={"version": context.draft.version + 1, "items": (*context.draft.items, child)}
        )
        return ToolResult(data={"plan": {"status": "planned"}}, draft=draft)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        organize_args = {
            "instruction": "협업 경험 아래 정리",
            "source_refs": [f"message:{message.id}"],
            "target_category_item_id": category_id,
        }
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "category",
                    "name": "block_edit",
                    "args": {
                        "action": "create_category",
                        "parent_id": "200",
                        "content": "협업 경험",
                        "explicit_request": {"message_id": str(message.id), "quote": text},
                    },
                },
                {"id": "organize", "name": "experience_organize", "args": organize_args},
            ],
        )

    async def retry_call():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "retry",
                    "name": "experience_organize",
                    "args": {
                        "instruction": "협업 경험 아래 정리",
                        "source_refs": [f"message:{message.id}"],
                        "target_category_item_id": category_id,
                    },
                }
            ],
        )

    class Committer:
        def __init__(self):
            self.sent = []

        async def commit(self, **kwargs):
            self.sent.append(kwargs)
            return CommitResult(
                request_id=kwargs["request_id"],
                previous_version=42,
                map_version=43,
                activity_id="200",
                previous_activity_version=7,
                activity_version=8,
                revert_to_version=42,
                can_revert=True,
                applied=[
                    {
                        "item_id": item.item_id,
                        "block_id": str(900 + i),
                        "path": "인턴",
                        "action": "add",
                    }
                    for i, item in enumerate(kwargs["items"])
                ],
            )

    tools = ToolRegistry({"block_edit": create_category, "experience_organize": organize})
    done = AIMessage(content="요청을 확인했어요.")
    # 정리에 실패한 답은 한 번 돌려보낸다. 그래도 정리하지 않으면 저장하지 않는다.
    responses = [choose, retry_call, done] if retry else [choose, done, done]
    committer = Committer()
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo, reader, saver, model=ScriptedModel(responses), tools=tools, committer=committer
        ).run(turn)
    if retry:
        assert result.status == "completed" and len(committer.sent) == 1
        assert committer.sent[0]["items"][1].parent_item_id == category_id
    else:
        assert result.status == "failed" and result.code == "category_content_incomplete"
        assert result.request.committed_version is None and committer.sent == []


class FailingFirst(Organized):
    """처음 몇 번은 변경안 검사에서 거절되는 대역."""

    def __init__(self, failures):
        super().__init__()
        self.failures = failures

    async def __call__(self, args, context):
        result = await super().__call__(args, context)
        if len(self.calls) <= self.failures:
            raise ToolDispatchError("invalid_plan", "원문에 없는 값이 있습니다: 5명")
        return result


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("failures", "asks", "organized", "last_code"),
    [
        # 거절된 뒤 고르기 전 원문으로 다시 불러도 고른 경험만 정리해 저장한다.
        (1, 1, 2, None),
        # 이미 정리했으면 다시 정리하지 않는다.
        (0, 1, 1, "selection_already_resolved"),
        (9, 3, 3, "selection_not_organized"),
    ],
)
async def test_organizing_again_after_choice_stays_within_chosen_experience(
    open_saver, repo, user_id, failures, asks, organized, last_code
):
    selected = FailingFirst(failures)
    async with open_saver() as (_, saver):
        turn, tools, event = await wait_for_choice(
            repo,
            user_id,
            saver,
            TWO,
            Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
            selected,
        )
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        args = {"instruction": BOTH, "source_refs": [f"message:{message.id}"]}
        again = [
            AIMessage(
                content="",
                tool_calls=[{"id": f"again-{n}", "name": "experience_organize", "args": args}],
            )
            for n in range(asks)
        ]
        committer = FakeCommitter()
        result = await runtime(
            repo, user_id, saver, tools, [*again, AIMessage(content="처리했어요.")], committer
        ).submit_selection(
            turn,
            SelectionSubmission(
                selection_id=event.selection_id, candidate_ids=(event.candidates[1].candidate_id,)
            ),
            verify_sources=allow,
        )
    assert result.status == "completed", result.code
    assert len(selected.calls) == organized
    assert all([s.text for s in call] == ["검수 업무를 자동화했다."] for call in selected.calls)
    # 고르지 않은 경험은 다시 정리하는 지시에도 없고, 거절 이유는 전달된다.
    assert all("결제" not in text for text in selected.instructions)
    assert all("원문에 없는 값이 있습니다: 5명" in text for text in selected.instructions[1:])
    assert len(committer.sent) == (0 if failures == 9 else 1)
    assert last_code is None or last_code in str(result.state.tool_messages[-1])


async def submit_second(repo, user_id, saver, selected, responses, *, extra_tools=None):
    """두 경험 중 두 번째를 고른 뒤, 모델 응답을 만드는 함수에 고른 상태를 넘겨 끝까지 실행한다."""
    turn, tools, event = await wait_for_choice(
        repo,
        user_id,
        saver,
        TWO,
        Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다."),
        selected,
    )
    if extra_tools:
        organize = build_organize_handler(selected, Candidates())
        tools = ToolRegistry({"experience_organize": organize, **extra_tools})
    message = await repo.messages.get_message(user_id, str(turn.session_id), str(turn.request_id))
    committer = FakeCommitter()
    agent = runtime(repo, user_id, saver, tools, responses(f"message:{message.id}"), committer)
    result = await agent.submit_selection(
        turn,
        SelectionSubmission(
            selection_id=event.selection_id, candidate_ids=(event.candidates[1].candidate_id,)
        ),
        verify_sources=allow,
    )
    return result, committer, agent._model


def call(name, call_id, **args):
    return AIMessage(content="", tool_calls=[{"id": call_id, "name": name, "args": args}])


class OrganizedFromChosen(Organized):
    """고른 원문을 근거로 적은 변경안을 만든다."""

    async def __call__(self, args, context):
        await super().__call__(args, context)
        item = {**DRAFT.items[0], "source_refs": list(args.source_refs)}
        draft = DRAFT.model_copy(update={"items": (item,)})
        return ToolResult(data={"status": "planned", "notices": ["기존 안내"]}, draft=draft)


@pytest.mark.asyncio
async def test_model_cannot_cancel_what_the_user_chose(open_saver, repo, user_id):
    edits = []

    async def edit(args, context):
        edits.append(args)
        return ToolResult(data={"status": "revised"})

    revise = call(
        "block_edit",
        "cancel",
        action="revise_draft",
        remove_item_ids=[DRAFT.items[0]["item_id"]],
    )
    async with open_saver() as (_, saver):
        result, committer, model = await submit_second(
            repo,
            user_id,
            saver,
            OrganizedFromChosen(),
            lambda ref: [revise, AIMessage(content="정리했어요.")],
            extra_tools={"block_edit": edit},
        )
    assert result.status == "completed", result.code
    assert edits == [] and len(committer.sent) == 1
    # 정리 결과에서 사용자가 직접 고른 경험임을 알 수 있다.
    seen = str(model.calls[0][-1].content)
    assert "기존 안내" in seen and "직접 고른 것입니다" in seen
    # 선택을 기다린다는 기록은 사용자가 고른 결과로 바뀐다.
    history = str([message.content for message in model.calls[0]])
    assert "awaiting_input" not in history and "선택을 기다립니다" not in history
    assert '"selected_by_user": ["검수 업무를 자동화했다."]' in history
    assert '"not_selected": ["결제 오류를 해결했다."]' in history
    assert "chosen_experience_removed" in str(result.state.tool_messages[-1])


class FailedPlanFirst(Organized):
    """첫 정리가 오류 없이 끝났지만 변경안을 만들지 못한 대역."""

    async def __call__(self, args, context):
        result = await super().__call__(args, context)
        if len(self.calls) > 1:
            return result
        plan = {"status": "failed", "followup": {"reason": "경험의 내용인지 판단하지 못했습니다."}}
        return ToolResult(data={"plan": plan})


@pytest.mark.asyncio
async def test_choice_without_a_plan_can_be_organized_again(open_saver, repo, user_id):
    selected = FailedPlanFirst()
    async with open_saver() as (_, saver):
        result, committer, _ = await submit_second(
            repo,
            user_id,
            saver,
            selected,
            # 문자열이 아닌 원문 ID가 와도 멈추지 않고 고른 원문으로 바꿔 쓴다.
            lambda ref: [
                call("experience_organize", "again", instruction=BOTH, source_refs=[{}]),
                AIMessage(content="정리했어요."),
            ],
        )
    assert result.status == "completed", result.code
    assert len(selected.calls) == 2 and len(committer.sent) == 1
    assert "경험의 내용인지 판단하지 못했습니다." in selected.instructions[1]


@pytest.mark.asyncio
async def test_repeating_the_chosen_sources_is_also_limited(open_saver, repo, user_id):
    selected = FailingFirst(9)

    def again(ref):
        async def repeat(n):
            refs = [selected.calls[0][0].source_id]
            return call("experience_organize", f"again-{n}", instruction="정리", source_refs=refs)

        return [*(lambda n=n: repeat(n) for n in range(3)), AIMessage(content="못 했어요.")]

    async with open_saver() as (_, saver):
        result, committer, _ = await submit_second(repo, user_id, saver, selected, again)
    assert result.status == "completed", result.code
    assert len(selected.calls) == 3 and committer.sent == []
    assert "selection_not_organized" in str(result.state.tool_messages[-1])
