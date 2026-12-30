"""프로그램 설명: 경험을 고르기 전에 만든 변경안이 저장되지 않는지 검증

작성자: 최진혁
최초 작성일: 2026.12.30
"""

import json
from types import SimpleNamespace

import pytest
from langchain_core.messages import AIMessage, ToolMessage, messages_to_dict

from features.experience_agent.agent.graph import _unfinished_category_content
from features.experience_agent.agent.state import DraftState, SourceEvidence
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolResult
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from features.experience_agent.tools.experience_organize.selection.early_drafts import (
    exclude_early_drafts,
)
from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
    load_waiting_selection,
)
from tests.test_features.test_experience_agent.test_agent.test_agent_commit import FakeCommitter
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import new_turn
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selection.test_selection_resume import (
    allow,
    build_graph,
    runtime,
)

GUIDE, FARM, RUN = "과학관에서 해설했다.", "수위 센서를 교체했다.", "팔찌 동선을 바꿨다."
ALL = f"{GUIDE} {FARM} {RUN}"


class CandidatesByCall:
    """정리를 부를 때마다 다른 경험을 찾는 대역."""

    def __init__(self, *groups):
        self.groups = [Candidates(*quotes) for quotes in groups]
        self.reconcile = self.groups[0].reconcile

    async def extract(self, payload):
        return await self.groups.pop(0).extract(payload)


def staged(context, *items):
    draft = context.draft
    return DraftState(
        version=draft.version + 1,
        items=(*draft.items, *items),
        edit_call_receipts=draft.edit_call_receipts,
    )


class Planned:
    """받은 원문을 그대로 추가하는 정리 대역."""

    def __init__(self):
        self.instructions = []

    async def __call__(self, args, context):
        self.instructions.append(args.instruction)
        by_id = {source.source_id: source for source in context.sources}
        changes = [
            {
                "item_id": f"o{context.draft.version + 1}-{index}",
                "action": "add",
                "parent_id": "300",
                "content": by_id[ref].text,
            }
            for index, ref in enumerate(args.source_refs)
        ]
        refs = [{"source_refs": [ref], "candidate_ids": ["c"]} for ref in args.source_refs]
        plan = [{"change": c, **r} for c, r in zip(changes, refs, strict=True)]
        return ToolResult(
            data={"plan": {"status": "planned", "items": plan}},
            draft=staged(context, *({**c, **r} for c, r in zip(changes, refs, strict=True))),
        )


async def edit(args, context):
    """사용자가 직접 부탁한 수정."""
    item = {"item_id": "edit", "action": "update", "target_id": "301", "content": "직접 고친 문장"}
    return ToolResult(data={"status": "staged"}, draft=staged(context, item))


async def choose_after(repo, user_id, saver, groups, picked, *, with_edit=False):
    """정리를 여러 번 나눠 부른 뒤 뜬 목록에서 고르고, 저장한 문장과 AI가 본 기록을 돌려준다."""
    turn = await new_turn(repo, user_id, ALL)

    async def split_calls():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        ref = f"message:{message.id}"
        calls = [
            {
                "id": f"organize-{index}",
                "name": "experience_organize",
                "args": {"instruction": quote, "source_refs": [ref]},
            }
            for index, quote in enumerate((GUIDE, FARM, RUN))
        ]
        if with_edit:
            args = {
                "action": "update",
                "target_id": "301",
                "content": "직접 고친 문장",
                "explicit_request": {"message_id": str(message.id), "quote": GUIDE},
            }
            calls.insert(0, {"id": "edit", "name": "block_edit", "args": args})
        return AIMessage(content="", tool_calls=calls)

    planned = Planned()
    organizer = build_organize_handler(planned, CandidatesByCall(*groups))
    tools = ToolRegistry({"experience_organize": organizer, "block_edit": edit})
    first = await runtime(repo, user_id, saver, tools, [split_calls]).run(turn)
    assert first.status == "awaiting_input", first.code
    event = await load_waiting_selection(
        build_graph(saver),
        repo,
        request=first.state.request,
        activity=first.state.activity,
        verify_sources=allow,
    )
    committer = FakeCommitter()
    resumed = runtime(repo, user_id, saver, tools, [AIMessage(content="정리했어요.")], committer)
    result = await resumed.submit_selection(
        turn,
        SelectionSubmission(
            selection_id=event.selection_id,
            candidate_ids=tuple(c.candidate_id for c in event.candidates if c.summary in picked),
        ),
        verify_sources=allow,
    )
    assert result.status == "completed", result.code
    (sent,) = committer.sent
    seen = [m for m in resumed._model.calls[0] if isinstance(m, ToolMessage)]
    return [item.content for item in sent["items"]], planned.instructions[-1], seen


LATE_LIST = [(GUIDE,), (FARM,), (GUIDE, FARM, RUN)]
FIRST_LIST = [(GUIDE, FARM, RUN)]


@pytest.mark.asyncio
@pytest.mark.parametrize("groups", [LATE_LIST, FIRST_LIST])
@pytest.mark.parametrize("picked", [(FARM,), (RUN,), (GUIDE, RUN), (GUIDE, FARM, RUN)])
async def test_only_chosen_experiences_are_saved_once(open_saver, repo, user_id, groups, picked):
    async with open_saver() as (_, saver):
        saved, instruction, _ = await choose_after(repo, user_id, saver, groups, picked)
    assert saved == list(picked)
    assert [quote for quote in (GUIDE, FARM, RUN) if quote in instruction] == list(picked)


@pytest.mark.asyncio
async def test_model_is_told_that_early_results_were_left_out(open_saver, repo, user_id):
    async with open_saver() as (_, saver):
        _, _, seen = await choose_after(repo, user_id, saver, LATE_LIST, (FARM,))
    early, last = seen[:2], seen[-1]
    assert all(json.loads(m.content)["data"]["status"] == "excluded_by_selection" for m in early)
    assert not any(GUIDE in message.content for message in early)
    assert json.loads(last.content)["data"]["plan"]["status"] == "planned"


@pytest.mark.asyncio
async def test_direct_edits_are_still_saved(open_saver, repo, user_id):
    async with open_saver() as (_, saver):
        saved, _, _ = await choose_after(repo, user_id, saver, LATE_LIST, (FARM,), with_edit=True)
    assert saved == ["직접 고친 문장", FARM]


def source(source_id, kind="message", **location):
    return SourceEvidence(source_id=source_id, kind=kind, text=ALL, location=location)


def excluded(items, messages=()):
    """메시지 1에서 만든 목록을 고른 뒤 남는 변경안."""
    sources = (
        source("message:1", message_id="1"),
        source("quote", source_ref="message:1"),
        source("file:9", "file", file_id="9"),
    )
    state = SimpleNamespace(
        sources=sources,
        draft=DraftState(version=3, items=items),
        tool_messages=tuple(messages_to_dict(list(messages))),
    )
    span = SimpleNamespace(source_ref="message:1")
    selection = SimpleNamespace(candidates=(SimpleNamespace(source_spans=(span,)),))
    return exclude_early_drafts(state, selection)


def added(item_id, *refs, **values):
    return {
        "item_id": item_id,
        "action": "add",
        "content": item_id,
        "source_refs": list(refs),
        **values,
    }


def test_results_from_another_file_are_kept():
    file_item, both = added("file", "file:9"), added("both", "quote", "file:9")
    draft, _ = excluded((added("early", "quote"), file_item, both))
    assert [item["item_id"] for item in draft.items] == ["file", "both"] and draft.version == 4


def test_nothing_changes_without_early_results():
    messages = [AIMessage(content="", tool_calls=[{"id": "1", "name": "x", "args": {}}])]
    draft, kept = excluded((added("file", "file:9"),), messages)
    assert draft.version == 3 and kept == messages_to_dict(messages)


def test_place_used_by_a_direct_edit_is_kept():
    move = {"item_id": "move", "action": "move", "target_id": "5", "parent_item_id": "early"}
    draft, _ = excluded((added("early", "quote"), added("other", "quote"), move))
    assert [item["item_id"] for item in draft.items] == ["early", "move"]


MINE = {"item_id": "mine", "action": "update", "target_id": "5", "content": "직접 고침"}
OVER = {**MINE, "item_id": "over", "content": "직접 고침, 과학관", "source_refs": ["quote"]}


@pytest.mark.parametrize(
    ("drafts", "left"),
    [
        ([[MINE], [OVER]], [MINE]),
        ([[MINE], None, [OVER], [OVER]], [MINE]),
        ([[MINE], [], [OVER]], []),  # 직접 부탁한 수정을 취소한 뒤 정리했다.
        ([[MINE], [], [MINE], [OVER]], [MINE]),
    ],
)
def test_direct_edit_comes_back_only_if_it_was_not_cancelled(drafts, left):
    messages = [
        ToolMessage(
            content=json.dumps({"draft": None if items is None else {"items": items}}),
            name="block_edit",
            tool_call_id=str(index),
        )
        for index, items in enumerate(drafts)
    ]
    draft, _ = excluded((OVER,), messages)
    assert list(draft.items) == left


def test_category_is_not_a_failure_when_its_early_content_is_left_out():
    category = {"item_id": "category", "action": "add", "content": "협업 경험"}
    early = added("early", "quote", parent_item_id="category")
    plan = {"status": "planned", "items": [{"change": early, "source_refs": ["quote"]}]}
    args = {"target_category_item_id": "category"}
    messages = [
        AIMessage(
            content="", tool_calls=[{"id": "1", "name": "experience_organize", "args": args}]
        ),
        ToolMessage(
            content=json.dumps({"status": "ok", "data": {"plan": plan}}),
            name="experience_organize",
            tool_call_id="1",
        ),
    ]
    draft, kept = excluded((category, early), messages)
    assert list(draft.items) == [category]
    assert not _unfinished_category_content(SimpleNamespace(draft=draft, tool_messages=kept))
