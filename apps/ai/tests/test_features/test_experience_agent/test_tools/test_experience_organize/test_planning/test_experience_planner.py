"""프로그램 설명: 경험 정리 2단계 계획·맵 구조 검사·숫자 검사·변경안 합치기 검증

작성자: 최진혁
최초 작성일: 2026.12.21
"""

from dataclasses import replace

import pytest

from features.experience_agent.agent.commit import build_commit_request
from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.agent.state import (
    DraftState,
    EditCallReceipt,
    SourceEvidence,
    create_initial_state,
)
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.integrations.map.templates import TemplateCatalog
from features.experience_agent.storage.turns import TurnInput
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.stage_category import stage_category_create
from features.experience_agent.tools.block_edit.stage_delete import stage_block_delete
from features.experience_agent.tools.block_edit.stage_move import stage_block_move
from features.experience_agent.tools.block_edit.stage_update import (
    stage_activity_rename,
    stage_block_update,
)
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import record_edit_call, validate_edit
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.experience_organize.candidates import CandidateBatch
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from features.experience_agent.tools.experience_organize.planning.fact_guard import (
    unsupported_tokens,
)
from features.experience_agent.tools.experience_organize.planning.map_policy import (
    MapPolicy,
    check_changes,
    infer_slots,
    written_by_category,
)
from features.experience_agent.tools.experience_organize.planning.planner import (
    ChangeWriting,
    FactAssignment,
    TwoStepPlanner,
)
from features.experience_agent.tools.experience_organize.planning.planning import (
    build_selected_organize_handler,
)
from features.experience_agent.tools.experience_organize.planning.reconcile import (
    ReconcileError,
    staged_items,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    build_selected_sources,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_sources.test_selected_file_context import (
    REQUEST,
    candidate,
    setup,
)

ACTIVITY = CurrentActivity(
    user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
)


def slot(slot_id, level, placeholder, anchor=False):
    return {
        "slot_id": slot_id,
        "level": level,
        "placeholder": placeholder,
        "example": "예시",
        "is_anchor": anchor,
    }


CATALOG = TemplateCatalog.model_validate(
    {
        "version": "v1",
        "sections": [
            {
                "section_id": "TASK",
                "label": "담당업무",
                "slots": [slot("TASK.SUMMARY", 4, "담당 업무 요약", True)],
                "templates": [
                    {
                        "template_id": "BASIC",
                        "label": "기본",
                        "slots": [
                            slot("TASK.BASIC.PURPOSE", 5, "업무 목적"),
                            slot("TASK.BASIC.RESULT", 5, "업무 결과"),
                        ],
                    },
                    {
                        "template_id": "OTHER",
                        "label": "기타",
                        "slots": [slot("TASK.OTHER.NOTE", 5, "기타 메모")],
                    },
                ],
            },
            {
                "section_id": "ACHIEVEMENT",
                "label": "주요성과",
                "slots": [slot("ACHIEVEMENT.QUANTITATIVE", 4, "정량 성과")],
            },
        ],
    }
)


def row(block_id, parent, level, kind="CONTENT", content=None, placeholder=None, position=0):
    return MapBlockRow(
        block_id=block_id,
        parent_id=parent,
        level=level,
        kind=kind,
        position=position,
        content=content,
        placeholder=placeholder,
        is_text_editable=kind in ("CONTENT", "EXPERIENCE"),
        is_deletable=True,
    )


BLOCKS = (
    row("20", None, 2, "EXPERIENCE", "인턴"),
    row("31", "20", 3, "SECTION_TASK"),
    row("32", "31", 4, content="결제 API 설계 담당 (2023)", placeholder="담당 업무 요약"),
    row("33", "32", 5, content="결제 실패 감소", placeholder="업무 목적"),
)


def add(item_id, *, parent_id=None, parent_item_id=None, **fields):
    item = {"item_id": item_id, "action": "add", **fields}
    if parent_id:
        item["parent_id"] = parent_id
    if parent_item_id:
        item["parent_item_id"] = parent_item_id
    return item


def codes(items):
    return [issue.code for issue in check_changes(items, BLOCKS, CATALOG)]


def test_existing_blocks_get_their_slot_from_the_guide_text():
    assert infer_slots(BLOCKS, CATALOG) == {"32": "TASK.SUMMARY", "33": "TASK.BASIC.PURPOSE"}


def test_written_lines_are_grouped_by_real_category_name():
    blocks = (*BLOCKS, row("34", "20", 3, content="협업 경험"))
    items = [
        {"item_id": "fill", "action": "update", "target_id": "33", "content": "빈 칸 채움"},
        add("learn", parent_id="20", section_kind="LEARNING"),
        add("anchor", parent_item_id="learn", content="기록의 중요성"),
        add("deep", parent_item_id="anchor", content="담당자도 함께 기록"),
        add("own", parent_id="34", content="역할 조율"),
        add("new", parent_id="20", content="대외 활동"),
        add("child", parent_item_id="new", content="통역 지원"),
        add("before", parent_id="32", content="앞서 만든 변경안"),
    ]
    ids = {item["item_id"] for item in items} - {"before"}
    assert written_by_category(items, ids, blocks) == {
        "담당업무": ["빈 칸 채움"],
        "배운 점": ["기록의 중요성", "담당자도 함께 기록"],
        "협업 경험": ["역할 조율"],
        "대외 활동": ["대외 활동", "통역 지원"],
    }


def test_written_lines_use_the_category_name_changed_in_the_same_request():
    blocks = (*BLOCKS, row("34", "20", 3, content="협업 경험"))
    items = [
        {"item_id": "rename", "action": "update", "target_id": "34", "content": "팀 활동"},
        add("own", parent_id="34", content="역할 조율"),
    ]
    assert written_by_category(items, {"own"}, blocks) == {"팀 활동": ["역할 조율"]}


def test_valid_new_category_anchor_and_template_slots_pass():
    items = [
        add("c", parent_id="20", section_kind="ACHIEVEMENT"),
        add("q", parent_item_id="c", slot_id="ACHIEVEMENT.QUANTITATIVE", content="일 2시간 단축"),
        add("r", parent_id="32", slot_id="TASK.BASIC.RESULT", content="실패율 감소"),
        add("a", parent_id="31", slot_id="TASK.SUMMARY"),
        add("n", parent_item_id="a", slot_id="TASK.OTHER.NOTE", content="메모"),
        {"item_id": "u", "action": "update", "target_id": "33", "content": "결제 실패 감소 목적"},
    ]
    assert codes(items) == []


@pytest.mark.parametrize(
    ("items", "code"),
    [
        ([add("c", parent_id="20", section_kind="TASK")], "duplicate_category"),
        (
            [add("x", parent_id="31", slot_id="TASK.BASIC.RESULT", content="x")],
            "slot_level_mismatch",
        ),
        ([add("x", parent_id="32", slot_id="TASK.OTHER.NOTE", content="x")], "mixed_templates"),
        ([add("x", parent_id="32", slot_id="TASK.BASIC.PURPOSE", content="x")], "duplicate_slot"),
        (
            [add("x", parent_id="31", slot_id="ACHIEVEMENT.QUANTITATIVE", content="x")],
            "slot_section_mismatch",
        ),
        ([add("x", parent_id="31", slot_id="TASK.NOPE", content="x")], "unknown_slot"),
        ([add("x", parent_id="32", content="자유 문장")], "template_slot_required"),
        ([add("x", parent_id="20", content="내 카테고리")], "category_required"),
        ([add("x", parent_id="33", content="x")], "too_deep"),
        (
            [add("x", parent_id="32", slot_id="TASK.BASIC.RESULT", content="가" * 501)],
            "content_too_long",
        ),
        (
            [{"item_id": "u", "action": "update", "target_id": "31", "content": "x"}],
            "category_rename_not_allowed",
        ),
        (
            [{"item_id": "u", "action": "update", "target_id": "20", "content": "x"}],
            "activity_rename_not_allowed",
        ),
        ([add("x", parent_item_id="nope", content="x")], "unknown_parent"),
    ],
)
def test_structure_rules_reject_wrong_places(items, code):
    assert code in codes(items)


def test_invented_numbers_and_english_names_are_found():
    source = ["검수 업무를 자동화해 하루 1,200건을 GA4로 확인했다"]
    assert unsupported_tokens("검수 자동화 → 일 1200건 확인(GA4)", source) == ()
    assert unsupported_tokens("검수 자동화 → 일 3000건, Figma 활용", source) == ("3000", "figma")


def test_number_with_unit_must_keep_its_unit():
    """원문에 '3명'만 있으면 계산해 붙인 '(3개월)'은 지어낸 값이다."""
    source = ["캡스톤 디자인 | 2024.09 ~ 2024.12 | 3명, 하루 2시간을 줄였다"]
    assert unsupported_tokens("2024.09 ~ 2024.12 (3개월)", source) == ("3개월",)
    assert unsupported_tokens("3명 팀, 일 2 시간 단축", source) == ()


def test_reconcile_replaces_repeated_update_and_merges_same_add():
    draft = (
        {
            "item_id": "d1",
            "action": "update",
            "target_id": "33",
            "content": "옛",
            "source_refs": ["s1"],
        },
        {
            "item_id": "d2",
            "action": "add",
            "parent_id": "20",
            "section_kind": "ACHIEVEMENT",
            "source_refs": ["s1"],
            "candidate_ids": ["a"],
        },
    )
    new = (
        {
            "item_id": "n1",
            "action": "update",
            "target_id": "33",
            "content": "새",
            "source_refs": ["s2"],
        },
        {
            "item_id": "n2",
            "action": "add",
            "parent_id": "20",
            "section_kind": "ACHIEVEMENT",
            "source_refs": ["s2"],
            "candidate_ids": ["b"],
        },
        {
            "item_id": "n3",
            "action": "add",
            "parent_item_id": "n2",
            "slot_id": "ACHIEVEMENT.QUANTITATIVE",
            "content": "x",
            "source_refs": ["s2"],
            "candidate_ids": ["b"],
        },
    )
    result = staged_items(draft, new)
    assert [item["item_id"] for item in result] == ["d2", "n1", "n3"]
    assert result[0]["source_refs"] == ["s1", "s2"] and result[0]["candidate_ids"] == ["a", "b"]
    assert result[2]["parent_item_id"] == "d2"
    with pytest.raises(ReconcileError):
        staged_items((), (new[0], {**new[0], "item_id": "n9"}))


class FakeReader:
    def __init__(self, activity=ACTIVITY):
        self.activity = activity
        self.calls = 0

    async def get_activity_snapshot(self, user_id, activity_id):
        self.calls += 1
        return CurrentActivitySnapshot(activity=self.activity, blocks=BLOCKS)


class FakeCatalog:
    async def get_catalog(self):
        return CATALOG


class FakeModel:
    def __init__(self, assign, write=None):
        self._assign, self._write = assign, write
        self.payloads = []

    async def assign(self, payload):
        self.payloads.append(payload)
        return FactAssignment.model_validate(self._assign(payload))

    async def write(self, payload):
        self.payloads.append(payload)
        return ChangeWriting.model_validate(self._write(payload))


MESSAGE = SourceEvidence(
    source_id="message:1",
    kind="message",
    text="결제 오류를 해결했다. 검수 업무를 자동화해서 하루 2시간을 줄였다.",
    location={"message_id": 1},
)


async def prepared(*chosen):
    candidates = [
        candidate("pay", MESSAGE, 0, 9),
        candidate("auto", MESSAGE, 12, len(MESSAGE.text)),
    ]
    selection, submission = setup(candidates, chosen)
    result = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(MESSAGE,)
    )
    return result.sources


def quote_of(payload, candidate_id):
    experience = next(e for e in payload["experiences"] if e["candidate_id"] == candidate_id)
    return experience["quotes"][0]["source_ref"]


async def run(model, sources, reader=None, draft=None, request=REQUEST, target=None):
    policy = MapPolicy(reader or FakeReader(), FakeCatalog())
    handler = build_selected_organize_handler(
        TwoStepPlanner(model, policy),
        policy,
        existing_contents=policy.existing_contents,
        written=policy.written,
    )
    context = ToolExecutionContext(
        request=request,
        activity=ACTIVITY,
        tool_call_id="call",
        sources=sources,
        draft=draft or DraftState(),
    )
    return await ToolRegistry({"experience_organize": handler}).execute(
        "experience_organize",
        {
            "instruction": "정리",
            "source_refs": [s.source_id for s in sources],
            **({"target_category_item_id": target} if target is not None else {}),
        },
        context,
    )


def auto_facts(payload, statement="검수 업무 자동화로 하루 2시간 절감"):
    ref = quote_of(payload, "auto")
    context = next(e for e in payload["experiences"] if e["candidate_id"] == "auto")["context"]
    return {
        "status": "ok",
        "facts": [
            {"fact_id": "f1", "candidate_id": "auto", "statement": statement, "source_refs": [ref]}
        ],
        "unused": [
            {"candidate_id": "auto", "source_ref": c["source_ref"], "reason": "unrelated"}
            for c in context
        ],
        # 검수 자동화는 기존 결제 API 업무(b_2)를 이어 쓰는 경험이라고 판단한 경우
        "same_episodes": [{"candidate_id": "auto", "anchor_alias": "b_2"}],
    }


@pytest.mark.parametrize("edit_kind", ["activity", "user_category"])
@pytest.mark.asyncio
async def test_organize_preserves_previously_staged_block_rename(edit_kind):
    sources = await prepared("auto")
    blocks = (*BLOCKS, row("34", "20", 3, content="협업 경험"))
    edit_message = (
        "활동 이름을 결제 개선으로 바꿔줘"
        if edit_kind == "activity"
        else "협업 경험 카테고리 이름을 팀 협업으로 바꿔줘"
    )
    message = edit_message + ". " + MESSAGE.text
    request = REQUEST.model_copy(update={"user_message": message})
    context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    snapshot = CurrentActivitySnapshot(ACTIVITY, blocks)
    if edit_kind == "activity":
        args = BlockEditInput(
            action="rename_activity",
            target_id="20",
            content="결제 개선",
            explicit_request={"message_id": "1", "quote": "활동 이름을 결제 개선으로 바꿔줘"},
        )
        staged = stage_activity_rename(args, context, snapshot)
    else:
        args = BlockEditInput(action="update", target_id="34", content="팀 협업")
        staged = stage_block_update(args, context, snapshot)

    class Reader(FakeReader):
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(
        FakeModel(auto_facts, write), sources, reader=Reader(), draft=staged.draft, request=request
    )
    assert result.data["plan"]["status"] == "planned"
    assert result.draft.items[0] == staged.draft.items[0]
    assert result.draft.edit_call_receipts == staged.draft.edit_call_receipts
    assert any(item.get("slot_id") == "TASK.BASIC.RESULT" for item in result.draft.items)
    turn = TurnInput(
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        user_message=request.user_message,
    )
    state = create_initial_state(turn, message_id=request.message_id, activity=ACTIVITY)
    commit = build_commit_request(state.model_copy(update={"draft": result.draft}))
    assert len(commit.items) == len(result.draft.items)
    assert commit.items[0].item_id == staged.draft.items[0]["item_id"]


@pytest.mark.asyncio
async def test_organize_preserves_previously_staged_delete():
    sources = await prepared("auto")
    snapshot = CurrentActivitySnapshot(ACTIVITY, (*BLOCKS, row("34", "20", 3, content="협업 경험")))
    quote = "협업 경험 카테고리를 삭제해줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". " + MESSAGE.text})
    context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    args = BlockEditInput(
        action="delete", target_id="34", explicit_request={"message_id": "1", "quote": quote}
    )
    staged = stage_block_delete(args, context, snapshot)

    class Reader(FakeReader):
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(
        FakeModel(auto_facts, write), sources, reader=Reader(), draft=staged.draft, request=request
    )
    assert result.data["plan"]["status"] == "planned"
    assert result.draft.items[0] == staged.draft.items[0]
    assert result.draft.edit_call_receipts == staged.draft.edit_call_receipts
    assert any(item.get("slot_id") == "TASK.BASIC.RESULT" for item in result.draft.items)
    assert not check_changes(
        result.draft.items, snapshot.blocks, CATALOG, existing_draft=staged.draft
    )
    assert "unsupported_action" in {
        issue.code for issue in check_changes(staged.draft.items, snapshot.blocks, CATALOG)
    }
    tampered = {**staged.draft.items[0], "target_id": "31"}
    assert "unsupported_action" in {
        issue.code
        for issue in check_changes(
            [tampered], snapshot.blocks, CATALOG, existing_draft=staged.draft
        )
    }


@pytest.mark.asyncio
async def test_organize_preserves_previously_staged_move():
    sources = await prepared("auto")
    snapshot = CurrentActivitySnapshot(ACTIVITY, (*BLOCKS, row("34", "20", 3, content="협업 경험")))
    quote = "협업 경험 카테고리를 맨 앞으로 옮겨줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". " + MESSAGE.text})
    context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    args = BlockEditInput(
        action="move",
        target_id="34",
        parent_id="20",
        placement="first",
        explicit_request={"message_id": "1", "quote": quote},
    )
    staged = stage_block_move(args, context, snapshot)

    class Reader(FakeReader):
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(
        FakeModel(auto_facts, write), sources, reader=Reader(), draft=staged.draft, request=request
    )
    assert result.data["plan"]["status"] == "planned"
    assert result.draft.items[0] == staged.draft.items[0]
    assert result.draft.edit_call_receipts == staged.draft.edit_call_receipts
    assert any(item.get("slot_id") == "TASK.BASIC.RESULT" for item in result.draft.items)
    assert not check_changes(
        result.draft.items, snapshot.blocks, CATALOG, existing_draft=staged.draft
    )
    assert "unsupported_action" in {
        issue.code for issue in check_changes(staged.draft.items, snapshot.blocks, CATALOG)
    }
    tampered = {**staged.draft.items[0], "target_id": "31"}
    assert "unsupported_action" in {
        issue.code
        for issue in check_changes(
            [tampered], snapshot.blocks, CATALOG, existing_draft=staged.draft
        )
    }


@pytest.mark.asyncio
async def test_organize_preserves_explicit_user_category_and_child_reference():
    sources = await prepared("auto")
    snapshot = CurrentActivitySnapshot(ACTIVITY, BLOCKS)
    quote = "커뮤니케이션 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". " + MESSAGE.text})
    context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    args = BlockEditInput(
        action="create_category",
        parent_id="20",
        content="커뮤니케이션 경험",
        explicit_request={"message_id": "1", "quote": quote},
    )
    staged = stage_category_create(args, context, snapshot)
    category = staged.draft.items[0]
    child = {
        "item_id": "child",
        "action": "add",
        "parent_item_id": category["item_id"],
        "content": "팀과 협업",
    }
    assert not check_changes(
        [category, child], snapshot.blocks, CATALOG, existing_draft=staged.draft
    )
    assert "category_required" in {
        issue.code for issue in check_changes([category], snapshot.blocks, CATALOG)
    }
    assert "category_required" in {
        issue.code
        for issue in check_changes(
            [{**category, "content": "변조"}], snapshot.blocks, CATALOG, existing_draft=staged.draft
        )
    }
    turn = TurnInput(
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        user_message=request.user_message,
    )
    state = create_initial_state(turn, message_id=request.message_id, activity=ACTIVITY)
    combined = staged.draft.model_copy(update={"items": (category, child)})
    commit = build_commit_request(state.model_copy(update={"draft": combined}))
    assert commit.items[1].parent_item_id == commit.items[0].item_id

    class Reader(FakeReader):
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(
        FakeModel(auto_facts, write), sources, reader=Reader(), draft=combined, request=request
    )
    assert result.data["plan"]["status"] == "planned"
    assert result.draft.items[:2] == combined.items
    assert result.draft.edit_call_receipts == staged.draft.edit_call_receipts
    assert any(item.get("slot_id") == "TASK.BASIC.RESULT" for item in result.draft.items)


@pytest.mark.asyncio
async def test_organize_actually_adds_sourced_content_under_new_user_category():
    sources = await prepared("auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(
        update={"user_message": quote + ". 그 아래에 검수 업무 경험을 정리해줘."}
    )
    context = ToolExecutionContext(request, ACTIVITY, "category", (), DraftState())
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="협업 경험",
            explicit_request={"message_id": "1", "quote": quote},
        ),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )
    target = staged.data["item_id"]

    def write(payload):
        assert payload["target_category"] == {"item_id": target, "name": "협업 경험"}
        return {
            "items": [
                {
                    "action": "add",
                    "content": "검수 업무 자동화로 하루 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    model = FakeModel(auto_facts, write)
    result = await run(model, sources, draft=staged.draft, request=request, target=target)
    assert result.data["plan"]["status"] == "planned"
    assert len(result.draft.items) == 2 and result.draft.items[0] == staged.draft.items[0]
    child = result.draft.items[1]
    assert child["action"] == "add" and child["parent_item_id"] == target
    assert child["content"] == "검수 업무 자동화로 하루 2시간 절감"
    assert child["source_refs"] and child["candidate_ids"] == ["auto"]
    assert child.get("slot_id") is None and child.get("section_kind") is None
    assert result.draft.edit_call_receipts == staged.draft.edit_call_receipts
    turn = TurnInput(
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        user_message=request.user_message,
    )
    state = create_initial_state(turn, message_id=request.message_id, activity=ACTIVITY)
    commit = build_commit_request(state.model_copy(update={"draft": result.draft}))
    assert commit.items[1].parent_item_id == commit.items[0].item_id

    # 같은 내용이 이미 같은 카테고리에 준비되어 있으면 출처만 합치고 중복하지 않는다.
    again = await run(
        FakeModel(auto_facts, write), sources, draft=result.draft, request=request, target=target
    )
    assert len(again.draft.items) == 2 and again.draft.items[1]["parent_item_id"] == target


@pytest.mark.asyncio
async def test_target_category_requires_untampered_recorded_creation_and_user_name():
    sources = await prepared("auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". 그 아래에 정리해줘."})
    context = ToolExecutionContext(request, ACTIVITY, "category", (), DraftState())
    args = BlockEditInput(
        action="create_category",
        parent_id="20",
        content="협업 경험",
        explicit_request={"message_id": "1", "quote": quote},
    )
    staged = stage_category_create(args, context, CurrentActivitySnapshot(ACTIVITY, BLOCKS))
    target = staged.data["item_id"]
    model = FakeModel(auto_facts, lambda payload: {"items": []})
    for draft, expected in (
        (DraftState(), "invalid_target_category"),
        (DraftState(items=staged.draft.items), "invalid_target_category"),
        (
            staged.draft.model_copy(
                update={"items": ({**staged.draft.items[0], "content": "변조"},)}
            ),
            "invalid_target_category",
        ),
    ):
        with pytest.raises(ToolDispatchError) as error:
            await run(model, sources, draft=draft, request=request, target=target)
        assert error.value.code == expected
    unnamed = request.model_copy(update={"user_message": "새 카테고리 아래에 정리해줘"})
    with pytest.raises(ToolDispatchError) as error:
        await run(model, sources, draft=staged.draft, request=unnamed, target=target)
    assert error.value.code == "target_category_unclear"
    assert model.payloads == []


@pytest.mark.asyncio
async def test_selected_experience_can_be_added_to_verified_saved_category():
    """저장된 사용자 카테고리도 확인한 ID 아래에 선택 원문만 추가한다."""
    sources = await prepared("auto")

    class Reader(FakeReader):
        async def get_activity_snapshot(self, user_id, activity_id):
            return CurrentActivitySnapshot(
                ACTIVITY, (*BLOCKS, row("34", "20", 3, content="협업 경험"))
            )

    reader = Reader()
    policy = MapPolicy(reader, FakeCatalog())

    async def verify(category_id, context):
        assert category_id == "34" and "협업 경험" in context.request.user_message

    def write(payload):
        assert payload["target_category"]["name"] == "협업 경험"
        return {
            "items": [
                {
                    "action": "add",
                    "content": "검수 업무 자동화로 하루 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    handler = build_selected_organize_handler(
        TwoStepPlanner(FakeModel(auto_facts, write), policy),
        policy,
        existing_contents=policy.existing_contents,
        validate_existing_category=verify,
    )
    request = REQUEST.model_copy(update={"user_message": "협업 경험에 정리해줘"})
    context = ToolExecutionContext(request, ACTIVITY, "call", sources, DraftState())
    result = await ToolRegistry({"experience_organize": handler}).execute(
        "experience_organize",
        {
            "instruction": "정리",
            "source_refs": [s.source_id for s in sources],
            "target_category_id": "34",
        },
        context,
    )
    assert result.draft.items[0]["parent_id"] == "34"
    assert result.draft.items[0]["content"] == "검수 업무 자동화로 하루 2시간 절감"


@pytest.mark.asyncio
async def test_target_category_rejects_planner_output_for_another_parent():
    from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_sources.test_selected_bundle import (
        planned,
    )

    sources = await prepared("auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". 그 아래에 정리해줘."})
    context = ToolExecutionContext(request, ACTIVITY, "category", sources, DraftState())
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="협업 경험",
            explicit_request={"message_id": "1", "quote": quote},
        ),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )

    async def wrong_plan(value):
        return planned(value, "auto", value.bundles[0].quotes[0].source_id)

    async def allow(plan, ctx):
        return True

    handler = build_selected_organize_handler(wrong_plan, allow)
    registry = ToolRegistry({"experience_organize": handler})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "experience_organize",
            {
                "instruction": "정리",
                "source_refs": [source.source_id for source in sources],
                "target_category_item_id": staged.data["item_id"],
            },
            replace(context, draft=staged.draft),
        )
    assert error.value.code == "invalid_target_category"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "item",
    [
        {
            "action": "add",
            "slot_id": "TASK.SUMMARY",
            "content": "검수 업무 자동화",
            "fact_ids": ["f1"],
        },
        {
            "action": "update",
            "target_alias": "b_2",
            "content": "검수 업무 자동화",
            "fact_ids": ["f1"],
        },
        {"action": "add", "content": "검수 업무 자동화로 하루 3시간 절감", "fact_ids": ["f1"]},
    ],
)
async def test_custom_category_rejects_wrong_shape_and_unsupported_numbers(item):
    sources = await prepared("auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". 그 아래에 정리해줘."})
    context = ToolExecutionContext(request, ACTIVITY, "category", (), DraftState())
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="협업 경험",
            explicit_request={"message_id": "1", "quote": quote},
        ),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )
    with pytest.raises(ToolDispatchError) as error:
        await run(
            FakeModel(auto_facts, lambda payload: {"items": [item]}),
            sources,
            draft=staged.draft,
            request=request,
            target=staged.data["item_id"],
        )
    assert error.value.code == "invalid_plan"


@pytest.mark.asyncio
async def test_custom_category_does_not_silently_save_only_some_facts():
    sources = await prepared("auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". 그 아래에 정리해줘."})
    context = ToolExecutionContext(request, ACTIVITY, "category", (), DraftState())
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="협업 경험",
            explicit_request={"message_id": "1", "quote": quote},
        ),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )

    def assign(payload):
        result = auto_facts(payload)
        result["facts"].append(
            {**result["facts"][0], "fact_id": "f2", "statement": "검수 업무 자동화"}
        )
        return result

    def incomplete(payload):
        return {"items": [{"action": "add", "content": "검수 업무 자동화", "fact_ids": ["f1"]}]}

    with pytest.raises(ToolDispatchError) as error:
        await run(
            FakeModel(assign, incomplete),
            sources,
            draft=staged.draft,
            request=request,
            target=staged.data["item_id"],
        )
    assert error.value.code == "invalid_plan"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "case", ["wrong_source", "unsupported_fact", "missing_experience", "valid"]
)
async def test_custom_category_requires_grounded_facts_for_every_selected_experience(case):
    sources = await prepared("pay", "auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". 그 아래에 두 경험을 정리해줘."})
    context = ToolExecutionContext(request, ACTIVITY, "category", (), DraftState())
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="협업 경험",
            explicit_request={"message_id": "1", "quote": quote},
        ),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )

    def assign(payload):
        pay_ref, auto_ref = quote_of(payload, "pay"), quote_of(payload, "auto")
        facts = [
            {
                "fact_id": "f1",
                "candidate_id": "auto",
                "statement": "검수 업무 자동화로 하루 2시간 절감",
                "source_refs": [auto_ref],
            }
        ]
        if case != "missing_experience":
            facts.append(
                {
                    "fact_id": "f2",
                    "candidate_id": "pay",
                    "statement": "결제 오류 99건 해결"
                    if case == "unsupported_fact"
                    else "결제 오류 해결",
                    "source_refs": [auto_ref if case == "wrong_source" else pay_ref],
                }
            )
        return {
            "status": "ok",
            "facts": facts,
            "unused": [
                {
                    "candidate_id": experience["candidate_id"],
                    "source_ref": source["source_ref"],
                    "reason": "관련 없는 주변 문맥",
                }
                for experience in payload["experiences"]
                for source in experience["context"]
            ],
        }

    def write(payload):
        assert case == "valid", (
            "근거가 잘못됐거나 선택한 경험이 빠지면 문장 작성 전에 중단해야 합니다."
        )
        return {
            "items": [
                {
                    "action": "add",
                    "content": "검수 업무 자동화로 하루 2시간 절감",
                    "fact_ids": ["f1"],
                },
                {"action": "add", "content": "결제 오류 해결", "fact_ids": ["f2"]},
            ]
        }

    model = FakeModel(assign, write)
    if case == "valid":
        result = await run(
            model, sources, draft=staged.draft, request=request, target=staged.data["item_id"]
        )
        assert result.data["plan"]["status"] == "planned"
        assert {item["content"] for item in result.draft.items[1:]} == {
            "검수 업무 자동화로 하루 2시간 절감",
            "결제 오류 해결",
        }
        assert {cid for item in result.draft.items[1:] for cid in item["candidate_ids"]} == {
            "pay",
            "auto",
        }
    else:
        with pytest.raises(ToolDispatchError) as error:
            await run(
                model, sources, draft=staged.draft, request=request, target=staged.data["item_id"]
            )
        assert error.value.code == "invalid_plan"
        assert len(model.payloads) == 1
        assert len(staged.draft.items) == 1


def test_only_unchanged_recorded_block_edit_can_bypass_organize_rename_rule():
    snapshot = CurrentActivitySnapshot(ACTIVITY, (*BLOCKS, row("34", "20", 3, content="협업")))
    message = "활동 이름을 결제 개선으로 바꿔줘"
    request = REQUEST.model_copy(update={"user_message": message})
    context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    args = BlockEditInput(
        action="rename_activity",
        target_id="20",
        content="결제 개선",
        explicit_request={"message_id": "1", "quote": message},
    )
    draft = stage_activity_rename(args, context, snapshot).draft
    (item,) = draft.items
    assert not check_changes(draft.items, snapshot.blocks, CATALOG, existing_draft=draft)
    tampered = {**item, "content": "허가되지 않은 이름"}
    assert "activity_rename_not_allowed" in {
        issue.code
        for issue in check_changes([tampered], snapshot.blocks, CATALOG, existing_draft=draft)
    }
    assert "activity_rename_not_allowed" in {
        issue.code for issue in check_changes([item], snapshot.blocks, CATALOG)
    }
    basic = {**item, "target_id": "31"}
    forged = replace(context, draft=draft)
    assert "category_rename_not_allowed" in {
        issue.code
        for issue in check_changes([basic], snapshot.blocks, CATALOG, existing_draft=forged.draft)
    }
    # 기본 카테고리는 호출 기록이 있어도 편집할 수 없다.
    unsafe = record_edit_call(
        DraftState(version=1, items=(basic,)), validate_edit(args, context, snapshot)
    )
    assert "category_rename_not_allowed" in {
        issue.code
        for issue in check_changes(unsafe.items, snapshot.blocks, CATALOG, existing_draft=unsafe)
    }


@pytest.mark.asyncio
async def test_two_step_plan_writes_refined_sentence_into_new_category_and_existing_anchor():
    sources = await prepared("auto")

    def write(payload):
        assert "[b_2] 〔TASK.SUMMARY · 앵커〕 결제 API 설계 담당 (2023)" in "\n".join(
            payload["activity_tree"]
        )
        assert "TASK.BASIC.RESULT" in payload["catalog"]
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "ACHIEVEMENT.QUANTITATIVE",
                    "content": "검수 자동화 → 일 2시간 단축",
                    "fact_ids": ["f1"],
                },
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                },
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    plan = result.data["plan"]
    assert plan["status"] == "planned"
    items = result.draft.items
    assert {
        "item_id": "o1-1",
        "action": "add",
        "parent_id": "20",
        "section_kind": "ACHIEVEMENT",
        "candidate_ids": ["auto"],
    }.items() <= items[0].items()
    assert items[0]["content"] is None and items[0]["source_refs"] == items[1]["source_refs"]
    assert (
        items[1]["parent_item_id"] == "o1-1"
        and items[1]["content"] == "검수 자동화 → 일 2시간 단축"
    )
    assert items[2]["parent_id"] == "32"
    assert all(entry["status"] == "confirmed" for entry in plan["coverage"])


@pytest.mark.asyncio
async def test_invented_number_wrong_place_and_other_experience_source_are_refused():
    sources = await prepared("pay", "auto")

    def invented(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 5시간 절감",
                    "fact_ids": ["f1"],
                }
            ],
            "skipped": [{"candidate_id": "pay", "reason": "이미 반영"}],
        }

    with pytest.raises(ToolDispatchError, match="원문에 없는 값"):
        await run(FakeModel(auto_facts, invented), sources)

    def misplaced(payload):
        plan = invented(payload)
        plan["items"][0] |= {"slot_id": "TASK.OTHER.NOTE", "content": "검수 자동화로 일 2시간 절감"}
        return plan

    with pytest.raises(ToolDispatchError, match="mixed_templates"):
        await run(FakeModel(auto_facts, misplaced), sources)

    def stolen(payload):
        plan = auto_facts(payload)
        plan["facts"][0]["source_refs"] = [quote_of(payload, "pay")]
        return plan

    # 다른 경험 원문을 근거로 든 사실은 빠지고, 남는 사실이 없으면 거절한다.
    with pytest.raises(ToolDispatchError, match="원문으로 확인되는 사실이 없습니다"):
        await run(FakeModel(stolen), sources)


@pytest.mark.asyncio
async def test_fact_with_invented_number_is_dropped_and_others_are_kept():
    sources = await prepared("auto")

    def facts(payload):
        plan = auto_facts(payload)
        good = plan["facts"][0]
        plan["facts"].append({**good, "fact_id": "f2", "statement": "매출 100억 달성"})
        return plan

    def write(payload):
        assert [f["fact_id"] for f in payload["facts"]] == ["f1"]
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(facts, write), sources)
    assert [item["content"] for item in result.draft.items] == ["검수 자동화로 일 2시간 절감"]


@pytest.mark.asyncio
async def test_update_may_keep_numbers_from_the_existing_block():
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {
                    "action": "update",
                    "target_alias": "b_2",
                    "content": "결제 API 설계 담당 (2023) / 검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    assert result.draft.items[0]["target_id"] == "32"


@pytest.mark.asyncio
async def test_status_without_changes_reports_need_question_or_no_change():
    sources = await prepared("auto")

    def need(payload):
        return {
            "status": "needs_source",
            "reason": "결과가 뒤에 있을 수 있습니다.",
            "ranges": [{"candidate_id": "auto", "direction": "after"}],
        }

    result = await run(FakeModel(need), sources)
    assert (
        result.draft is None
        and result.data["plan"]["followup"]["ranges"][0]["direction"] == "after"
    )

    def ask(payload):
        return {"status": "needs_clarification", "reason": "기간 불명", "question": "언제인가요?"}

    result = await run(FakeModel(ask), sources)
    assert result.data["plan"]["followup"]["question"] == "언제인가요?"

    def nothing(payload):
        plan = auto_facts(payload)
        plan["unused"] = [
            *plan["unused"],
            {
                "candidate_id": "auto",
                "source_ref": quote_of(payload, "auto"),
                "reason": "already_in_map",
            },
        ]
        plan["facts"] = []
        return plan

    result = await run(FakeModel(nothing), sources)
    assert result.data["plan"]["status"] == "no_change" and result.draft is None
    assert result.data["plan"]["skipped"] == [
        {"candidate_id": "auto", "reason": "새로 반영할 사실이 없습니다."}
    ]


@pytest.mark.asyncio
async def test_changed_activity_version_stops_before_calling_the_model():
    sources = await prepared("auto")
    model = FakeModel(auto_facts)
    changed = ACTIVITY.model_copy(update={"activity_version": 4})
    with pytest.raises(ToolDispatchError, match="바뀌었습니다"):
        await run(model, sources, reader=FakeReader(changed))
    assert model.payloads == []


@pytest.mark.asyncio
async def test_second_call_sees_draft_and_replaces_same_block_update():
    sources = await prepared("auto")
    draft = DraftState(
        version=1,
        edit_call_receipts=(EditCallReceipt(item_id="be_previous", fingerprint="a" * 64),),
        items=(
            {
                "item_id": "o1-1",
                "action": "update",
                "target_id": "33",
                "content": "결제 실패 감소",
                "source_refs": ["x"],
                "candidate_ids": ["auto"],
            },
        ),
    )

    def write(payload):
        assert payload["draft"] == ['- [o1-1] b_3 수정 → "결제 실패 감소"']
        return {
            "items": [
                {
                    "action": "update",
                    "target_alias": "b_3",
                    "content": "결제 실패 감소 / 검수 업무 자동화",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources, draft=draft)
    assert [item["item_id"] for item in result.draft.items] == ["o2-1"]
    assert result.draft.version == 2
    assert result.draft.edit_call_receipts == draft.edit_call_receipts


@pytest.mark.asyncio
async def test_new_episode_gets_anchor_built_by_code_under_existing_category():
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.OTHER.NOTE",
                    "episode": "ep1",
                    "content": "검수 업무 자동화",
                    "fact_ids": ["f1"],
                },
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "episode": "ep1",
                    "content": "정산 검수 자동화",
                    "fact_ids": ["f1"],
                },
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    anchor, note = result.draft.items
    assert anchor["parent_id"] == "31" and anchor["slot_id"] == "TASK.SUMMARY"
    assert anchor["content"] == "정산 검수 자동화"
    assert note["parent_item_id"] == anchor["item_id"]


@pytest.mark.asyncio
async def test_dropped_fact_gets_one_retry_and_messy_alias_is_cleaned():
    sources = await prepared("auto")
    calls = []

    def write(payload):
        calls.append(payload)
        if "problems" not in payload:
            return {"items": []}
        assert "f1" in payload["problems"][0] and payload["previous_items"] == []
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "[b_2] 〔TASK.SUMMARY · 앵커〕 결제 API 설계 담당",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    assert len(calls) == 2 and result.draft.items[0]["parent_id"] == "32"

    model = FakeModel(auto_facts, lambda payload: {"items": []})
    with pytest.raises(ToolDispatchError, match="쓰지 않은 사실"):
        await run(model, sources)


@pytest.mark.asyncio
async def test_partly_written_plan_is_kept_when_retry_still_drops_a_fact():
    """다시 써도 일부 사실만 빠지면 제대로 쓴 작업은 버리지 않는다."""
    sources = await prepared("auto")

    def two_facts(payload):
        facts = auto_facts(payload)
        first = facts["facts"][0]
        return {**facts, "facts": [first, {**first, "fact_id": "f2"}]}

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(two_facts, write), sources)
    assert [item["content"] for item in result.draft.items] == ["검수 자동화로 일 2시간 절감"]


@pytest.mark.asyncio
async def test_detail_slots_without_episode_join_the_only_new_anchor():
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {"action": "add", "slot_id": "TASK.SUMMARY", "episode": "x", "fact_ids": ["f1"]},
                {
                    "action": "add",
                    "slot_id": "TASK.OTHER.NOTE",
                    "content": "검수 업무 자동화",
                    "fact_ids": ["f1"],
                },
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    anchor, note = result.draft.items
    assert note["parent_item_id"] == anchor["item_id"] and anchor["content"] is None


def note(**fields):
    return {"action": "add", "content": "검수 업무 자동화", "fact_ids": ["f1"], **fields}


@pytest.mark.asyncio
async def test_unnamed_summary_joins_named_episode_and_beats_unrelated_old_anchor():
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "content": "정산 검수 자동화",
                    "fact_ids": ["f1"],
                },
                note(slot_id="TASK.OTHER.NOTE", episode="ep1"),
            ]
        }

    anchor, child = (await run(FakeModel(auto_facts, write), sources)).draft.items
    assert child["parent_item_id"] == anchor["item_id"]

    def wrong_anchor(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "content": "정산 검수 자동화",
                    "fact_ids": ["f1"],
                },
                note(slot_id="TASK.OTHER.NOTE", anchor_alias="b_2"),
            ]
        }

    anchor, child = (await run(FakeModel(auto_facts, wrong_anchor), sources)).draft.items
    assert child["parent_item_id"] == anchor["item_id"] and child["parent_id"] is None


@pytest.mark.asyncio
async def test_copied_map_sentence_and_unchanged_update_become_no_change():
    sources = await prepared("auto")

    def copy(payload):
        return {
            "items": [
                note(slot_id="TASK.BASIC.RESULT", anchor_alias="b_2", content="결제 실패 감소."),
                {
                    "action": "update",
                    "target_alias": "b_2",
                    "content": "결제 API 설계 담당 (2023)",
                    "fact_ids": ["f1"],
                },
            ]
        }

    result = await run(FakeModel(auto_facts, copy), sources)
    assert result.draft is None and result.data["plan"]["status"] == "no_change"
    assert result.data["plan"]["skipped"][0]["reason"] == "이미 맵에 있는 내용입니다."

    def copied_anchor(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "episode": "e",
                    "content": "결제 API 설계 담당 (2023)",
                    "fact_ids": ["f1"],
                },
                note(slot_id="TASK.BASIC.RESULT", episode="e"),
            ]
        }

    (child,) = (await run(FakeModel(auto_facts, copied_anchor), sources)).draft.items
    assert child["parent_id"] == "32"


@pytest.mark.asyncio
async def test_structure_problem_is_sent_back_once_and_fixed_output_is_used():
    sources = await prepared("auto")
    seen = []

    def write(payload):
        seen.append(payload)
        slot_id = "TASK.BASIC.PURPOSE" if "problems" not in payload else "TASK.BASIC.RESULT"
        return {"items": [note(slot_id=slot_id, anchor_alias="b_2")]}

    result = await run(FakeModel(auto_facts, write), sources)
    assert "duplicate_slot" in seen[1]["problems"][0] and "update" in seen[1]["problems"][0]
    assert result.draft.items[0]["slot_id"] == "TASK.BASIC.RESULT"


@pytest.mark.asyncio
async def test_model_sees_short_source_names_and_two_experiences_get_separate_anchors():
    sources = await prepared("pay", "auto")
    model = FakeModel(lambda payload: {"status": "ok", "facts": []})

    def facts(payload):
        refs = [q["source_ref"] for e in payload["experiences"] for q in e["quotes"]]
        assert all(ref.startswith("s") and len(ref) <= 3 for ref in refs)
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": "pay",
                    "statement": "결제 오류 해결",
                    "source_refs": [quote_of(payload, "pay")],
                },
                {
                    "fact_id": "f2",
                    "candidate_id": "auto",
                    "statement": "검수 업무 자동화",
                    "source_refs": [quote_of(payload, "auto")],
                },
            ],
            "unused": [
                {
                    "candidate_id": e["candidate_id"],
                    "source_ref": c["source_ref"],
                    "reason": "관계없음",
                }
                for e in payload["experiences"]
                for c in e["context"]
            ],
        }

    def write(payload):
        return {
            "items": [
                note(slot_id="TASK.OTHER.NOTE", content="결제 오류 해결"),
                note(slot_id="TASK.OTHER.NOTE", fact_ids=["f2"]),
            ]
        }

    result = await run(FakeModel(facts, write), sources)
    anchors = [i for i in result.draft.items if i["slot_id"] == "TASK.SUMMARY"]
    assert len(anchors) == 2
    assert {tuple(a["candidate_ids"]) for a in anchors} == {("pay",), ("auto",)}

    def typo(payload):
        plan = facts(payload)
        plan["facts"][0]["source_refs"] = ["s99"]
        return plan

    with pytest.raises(ToolDispatchError, match="알 수 없는 원문 이름"):
        await run(FakeModel(typo, write), sources)
    del model


@pytest.mark.asyncio
async def test_two_experiences_under_one_old_anchor_are_sent_back():
    sources = await prepared("pay", "auto")
    seen = []

    def facts(payload):
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": "pay",
                    "statement": "결제 오류 해결",
                    "source_refs": [quote_of(payload, "pay")],
                },
                {
                    "fact_id": "f2",
                    "candidate_id": "auto",
                    "statement": "검수 업무 자동화",
                    "source_refs": [quote_of(payload, "auto")],
                },
            ],
            "unused": [
                {
                    "candidate_id": e["candidate_id"],
                    "source_ref": c["source_ref"],
                    "reason": "관계없음",
                }
                for e in payload["experiences"]
                for c in e["context"]
            ],
            "same_episodes": [
                {"candidate_id": "pay", "anchor_alias": "b_2"},
                {"candidate_id": "auto", "anchor_alias": "b_2"},
            ],
        }

    def write(payload):
        seen.append(payload)
        second = {"anchor_alias": "b_2"} if "problems" not in payload else {"episode": "new"}
        return {
            "items": [
                note(slot_id="TASK.BASIC.RESULT", anchor_alias="b_2", content="결제 오류 해결"),
                note(slot_id="TASK.OTHER.NOTE", fact_ids=["f2"], **second),
            ]
        }

    result = await run(FakeModel(facts, write), sources)
    assert "같은 기존 앵커" in seen[1]["problems"][0]
    assert [i["slot_id"] for i in result.draft.items] == [
        "TASK.BASIC.RESULT",
        "TASK.SUMMARY",
        "TASK.OTHER.NOTE",
    ]


@pytest.mark.asyncio
async def test_update_that_erases_existing_text_is_sent_back():
    sources = await prepared("auto")
    seen = []

    def write(payload):
        seen.append(payload)
        content = (
            "검수 업무 자동화"
            if "problems" not in payload
            else "결제 API 설계 담당 (2023) / 검수 업무 자동화"
        )
        return {
            "items": [
                {"action": "update", "target_alias": "b_2", "content": content, "fact_ids": ["f1"]}
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    assert "기존 내용이 사라졌습니다" in seen[1]["problems"][0]
    assert result.draft.items[0]["content"].startswith("결제 API 설계 담당 (2023)")


@pytest.mark.asyncio
async def test_organize_preserves_latest_user_edit_and_allows_its_number():
    sources = await prepared("auto")
    message = "결제 실패 감소를 결제 실패 8% 감소로 바꿔줘. " + MESSAGE.text
    request = REQUEST.model_copy(update={"user_message": message})
    edit_context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    staged = stage_block_update(
        BlockEditInput(action="update", target_id="33", content="결제 실패 8% 감소"),
        edit_context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )
    seen = []

    def write(payload):
        seen.append(payload)
        content = (
            "결제 실패 감소 / 검수 업무 자동화"
            if "problems" not in payload
            else "결제 실패 8% 감소 / 검수 업무 자동화"
        )
        return {
            "items": [
                {
                    "action": "update",
                    "target_alias": "b_3",
                    "content": content,
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources, draft=staged.draft, request=request)
    assert "결제 실패 8% 감소" in seen[1]["problems"][0]
    assert result.draft.items[0]["content"] == "결제 실패 8% 감소 / 검수 업무 자동화"
    assert result.draft.edit_call_receipts == staged.draft.edit_call_receipts


@pytest.mark.asyncio
async def test_organize_never_replaces_user_edit_when_model_repeats_older_content():
    sources = await prepared("auto")
    message = "결제 실패 감소를 결제 실패 8% 감소로 바꿔줘. " + MESSAGE.text
    request = REQUEST.model_copy(update={"user_message": message})
    context = ToolExecutionContext(request, ACTIVITY, "edit", (), DraftState())
    staged = stage_block_update(
        BlockEditInput(action="update", target_id="33", content="결제 실패 8% 감소"),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )

    def wrong(payload):
        return {
            "items": [
                {
                    "action": "update",
                    "target_alias": "b_3",
                    "content": "결제 실패 감소 / 검수 업무 자동화",
                    "fact_ids": ["f1"],
                }
            ]
        }

    with pytest.raises(ToolDispatchError, match="기존 내용이 사라졌습니다"):
        await run(FakeModel(auto_facts, wrong), sources, draft=staged.draft, request=request)
    assert staged.draft.items[0]["content"] == "결제 실패 8% 감소"


@pytest.mark.asyncio
async def test_new_episode_name_written_as_anchor_alias_becomes_episode():
    """모델이 새 에피소드 이름을 anchor_alias 칸에 써도 새 앵커로 묶는다."""
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "anchor_alias": "ep1",
                    "content": "정산 검수 자동화",
                    "fact_ids": ["f1"],
                },
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "ep1",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                },
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    anchor, note = result.draft.items
    assert anchor["slot_id"] == "TASK.SUMMARY" and anchor["content"] == "정산 검수 자동화"
    assert note["parent_item_id"] == anchor["item_id"]


class TemplateReader(FakeReader):
    """담당업무에 사용자가 쓴 묶음 하나와 통째로 빈 템플릿 묶음 하나가 있는 맵."""

    def __init__(self, filled_empty=False):
        super().__init__()
        self.blocks = (
            *BLOCKS,
            row("40", "31", 4, placeholder="담당 업무 요약", position=1),
            row("41", "40", 5, placeholder="업무 목적"),
            row(
                "42",
                "40",
                5,
                placeholder="업무 결과",
                position=1,
                content="이미 쓴 결과" if filled_empty else None,
            ),
        )

    async def get_activity_snapshot(self, user_id, activity_id):
        return CurrentActivitySnapshot(activity=self.activity, blocks=self.blocks)


def episode(*slot_contents):
    return lambda payload: {
        "items": [
            {
                "action": "add",
                "slot_id": slot_id,
                "episode": "ep1",
                "content": content,
                "fact_ids": ["f1"],
            }
            for slot_id, content in slot_contents
        ]
    }


new_episode = episode(
    ("TASK.SUMMARY", "정산 검수 자동화"), ("TASK.BASIC.RESULT", "검수 자동화로 일 2시간 절감")
)


@pytest.mark.asyncio
async def test_new_episode_fills_fully_empty_template_instead_of_adding_another():
    """새 활동의 빈 템플릿 옆에 새 묶음을 만들지 않고 빈 칸을 채운다."""
    sources = await prepared("auto")
    result = await run(FakeModel(auto_facts, new_episode), sources, reader=TemplateReader())
    anchor, filled = result.draft.items
    assert anchor["action"] == "update" and anchor["target_id"] == "40"
    assert anchor["content"] == "정산 검수 자동화"
    assert filled["action"] == "update" and filled["target_id"] == "42"
    assert filled["content"] == "검수 자동화로 일 2시간 절감"


@pytest.mark.asyncio
async def test_empty_template_of_other_kind_is_not_reused():
    """빈 묶음과 다른 템플릿의 칸을 쓰면 섞지 않고 새 묶음을 만든다."""
    sources = await prepared("auto")
    other = episode(("TASK.SUMMARY", "정산 검수 자동화"), ("TASK.OTHER.NOTE", "검수 업무 자동화"))
    result = await run(FakeModel(auto_facts, other), sources, reader=TemplateReader())
    anchor, note = result.draft.items
    assert anchor["action"] == "add" and anchor["parent_id"] == "31"
    assert note["parent_item_id"] == anchor["item_id"]


@pytest.mark.asyncio
async def test_partly_written_template_is_left_alone():
    sources = await prepared("auto")
    result = await run(
        FakeModel(auto_facts, new_episode), sources, reader=TemplateReader(filled_empty=True)
    )
    anchor = result.draft.items[0]
    assert anchor["action"] == "add" and anchor["parent_id"] == "31"


@pytest.mark.asyncio
async def test_add_to_slot_with_existing_empty_block_fills_it():
    """새 활동의 빈 칸(예: 기간)에 같은 칸을 또 추가하지 않고 그 빈 칸을 채운다."""
    sources = await prepared("auto")
    write = episode(("TASK.BASIC.RESULT", "검수 자동화로 일 2시간 절감"))

    def under_empty_anchor(payload):
        plan = write(payload)
        plan["items"][0] |= {"episode": None, "anchor_alias": "b_4"}
        return plan

    result = await run(FakeModel(auto_facts, under_empty_anchor), sources, reader=TemplateReader())
    (filled,) = result.draft.items
    assert filled["action"] == "update" and filled["target_id"] == "42"


@pytest.mark.asyncio
async def test_new_anchor_without_text_reuses_empty_template():
    """대표 문장 없이 새 묶음을 만들려 해도 빈 템플릿 묶음이 있으면 그 칸을 채운다."""
    sources = await prepared("auto")
    write = episode(("TASK.SUMMARY", ""), ("TASK.BASIC.RESULT", "검수 자동화로 일 2시간 절감"))

    def no_anchor_text(payload):
        plan = write(payload)
        plan["items"][0].pop("content")
        return plan

    result = await run(FakeModel(auto_facts, no_anchor_text), sources, reader=TemplateReader())
    (filled,) = result.draft.items
    assert filled["action"] == "update" and filled["target_id"] == "42"


@pytest.mark.asyncio
async def test_two_sentences_for_one_slot_are_merged_into_one_block():
    """같은 칸에 문장을 나눠 써도 중복 칸으로 실패하지 않고 한 칸에 합친다."""
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                },
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 업무 자동화.",
                    "fact_ids": ["f1"],
                },
            ]
        }

    result = await run(FakeModel(auto_facts, write), sources)
    (merged,) = result.draft.items
    assert merged["content"] == "검수 자동화로 일 2시간 절감, 검수 업무 자동화."


@pytest.mark.asyncio
async def test_other_project_is_not_attached_to_filled_old_anchor():
    """1단계가 같은 업무라고 하지 않은 경험은 모델이 기존 앵커를 가리켜도 새 묶음으로 만든다."""
    sources = await prepared("auto")

    def facts(payload):
        plan = auto_facts(payload)
        plan.pop("same_episodes")
        return plan

    def write(payload):
        assert payload["facts"][0]["same_episode"] is None
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "anchor_alias": "b_2",
                    "content": "검수 자동화로 일 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(facts, write), sources)
    anchor, child = result.draft.items
    assert anchor["action"] == "add" and anchor["parent_id"] == "31"
    assert child["parent_item_id"] == anchor["item_id"]


@pytest.mark.asyncio
async def test_retry_that_writes_only_missing_fact_is_added_to_first_answer():
    """다시 쓰라고 했을 때 빠진 사실 하나만 돌려줘도 앞에서 쓴 칸을 버리지 않는다."""
    sources = await prepared("auto")

    def facts(payload):
        plan = auto_facts(payload)
        good = plan["facts"][0]
        plan["facts"].append({**good, "fact_id": "f2", "statement": "검수 업무 자동화"})
        return plan

    def write(payload):
        if "problems" not in payload:
            return {
                "items": [
                    {
                        "action": "add",
                        "slot_id": "TASK.BASIC.RESULT",
                        "anchor_alias": "b_2",
                        "content": "검수 자동화로 일 2시간 절감",
                        "fact_ids": ["f1"],
                    }
                ]
            }
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.OTHER.NOTE",
                    "episode": "ep9",
                    "content": "검수 업무 자동화",
                    "fact_ids": ["f2"],
                }
            ]
        }

    result = await run(FakeModel(facts, write), sources)
    contents = [item.get("content") for item in result.draft.items]
    assert "검수 자동화로 일 2시간 절감" in contents and "검수 업무 자동화" in contents


@pytest.mark.asyncio
async def test_retry_that_rewrites_only_the_flagged_item_keeps_the_rest():
    """지어낸 값을 고치라고 했을 때 그 칸만 다시 써도 나머지 칸은 앞 답안대로 남긴다."""
    sources = await prepared("auto")

    def facts(payload):
        plan = auto_facts(payload)
        good = plan["facts"][0]
        plan["facts"].append({**good, "fact_id": "f2", "statement": "검수 업무 자동화"})
        return plan

    def write(payload):
        result = {
            "action": "add",
            "slot_id": "TASK.BASIC.RESULT",
            "anchor_alias": "b_2",
            "content": "검수 자동화로 일 2시간(4개월) 절감",
            "fact_ids": ["f1"],
        }
        if "problems" in payload:
            return {"items": [result | {"content": "검수 자동화로 일 2시간 절감"}]}
        note = {
            "action": "add",
            "slot_id": "TASK.OTHER.NOTE",
            "episode": "ep9",
            "content": "검수 업무 자동화",
            "fact_ids": ["f2"],
        }
        return {"items": [result, note]}

    result = await run(FakeModel(facts, write), sources)
    contents = [item.get("content") for item in result.draft.items]
    assert "검수 자동화로 일 2시간 절감" in contents and "검수 업무 자동화" in contents


@pytest.mark.asyncio
async def test_existing_category_name_is_resolved_only_in_current_activity():
    """이름 오입력은 유일한 본인 카테고리로만 바꾸고 다른 활동·불명확한 이름은 차단한다."""
    from types import SimpleNamespace

    from features.experience_agent.tools.experience_organize.handler import _resolve_category
    from features.experience_agent.tools.experience_organize.tool import ExperienceOrganizeInput

    request = REQUEST.model_copy(update={"user_message": "협업 경험에 정리해줘"})
    context = ToolExecutionContext(request, ACTIVITY, "call", (), DraftState())
    args = ExperienceOrganizeInput(
        instruction="정리", source_refs=("message:1",), target_category_item_id="협업 경험"
    )

    class Policy:
        def __init__(self, blocks):
            self.blocks = blocks

        async def view(self, activity):
            return SimpleNamespace(blocks=self.blocks)

    target = row("34", "20", 3, content="협업 경험")
    resolved = await _resolve_category(Policy([target]), args, context)
    assert resolved.target_category_id == "34" and resolved.target_category_item_id is None
    foreign = row("35", "99", 3, content="협업 경험")
    with pytest.raises(ToolDispatchError):
        await _resolve_category(
            Policy([foreign]),
            args.model_copy(update={"target_category_item_id": None, "target_category_id": "35"}),
            context,
        )
    unnamed = request.model_copy(update={"user_message": "다른 경험을 정리해줘"})
    with pytest.raises(ToolDispatchError):
        await _resolve_category(
            Policy([target]),
            args,
            ToolExecutionContext(unnamed, ACTIVITY, "call", (), DraftState()),
        )
    ambiguous = await _resolve_category(
        Policy([target, row("36", "20", 3, content="협업 경험")]), args, context
    )
    assert ambiguous.target_category_id is None


@pytest.mark.asyncio
async def test_assign_retries_when_selected_experience_or_context_is_omitted():
    """1단계가 일부 경험·context를 빠뜨리면 1회 보정하고 앞선 경험 결과와 합친다."""
    sources = await prepared("pay", "auto")
    assign_calls = []

    def assign(payload):
        assign_calls.append(payload)
        pay_exp = next(e for e in payload["experiences"] if e["candidate_id"] == "pay")
        auto_exp = next(e for e in payload["experiences"] if e["candidate_id"] == "auto")
        assert pay_exp["context"] and auto_exp["context"]
        if len(assign_calls) == 1:
            return {
                "status": "ok",
                "facts": [
                    {
                        "fact_id": "f1",
                        "candidate_id": "pay",
                        "statement": "결제 오류 해결",
                        "source_refs": [pay_exp["quotes"][0]["source_ref"]],
                    }
                ],
                "unused": [
                    {
                        "candidate_id": "pay",
                        "source_ref": c["source_ref"],
                        "reason": "other_experience",
                    }
                    for c in pay_exp["context"]
                ],
            }
        # 재시도에서는 빠진 경험(auto)만 돌려주고 fact_id도 f1로 겹치게 보내 병합·ID 중복 해소를 검증한다.
        problems = " ".join(payload.get("problems", ()))
        assert "auto" in problems
        assert [f["candidate_id"] for f in payload["previous_facts"]] == ["pay"]
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": "auto",
                    "statement": "검수 업무 자동화로 하루 2시간 절감",
                    "source_refs": [auto_exp["quotes"][0]["source_ref"]],
                }
            ],
            "unused": [
                {
                    "candidate_id": "auto",
                    "source_ref": c["source_ref"],
                    "reason": "other_experience",
                }
                for c in auto_exp["context"]
            ],
        }

    def write(payload):
        by_cand = {f["candidate_id"]: f["fact_id"] for f in payload["facts"]}
        assert set(by_cand) == {"pay", "auto"}
        assert by_cand["pay"] != by_cand["auto"]
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "episode": "ep1",
                    "content": "결제 오류 해결",
                    "fact_ids": [by_cand["pay"]],
                },
                {
                    "action": "add",
                    "slot_id": "ACHIEVEMENT.QUANTITATIVE",
                    "content": "검수 자동화로 하루 2시간 절감",
                    "fact_ids": [by_cand["auto"]],
                },
            ]
        }

    result = await run(FakeModel(assign, write), sources)
    plan = result.data["plan"]
    assert len(assign_calls) == 2
    assert plan["status"] == "planned"
    assert plan["skipped"] == []
    assert all(entry["status"] == "confirmed" for entry in plan["coverage"])
    assert {cid for item in result.draft.items for cid in item["candidate_ids"]} == {"pay", "auto"}


@pytest.mark.asyncio
async def test_unconfirmed_candidate_after_assign_retry_reports_unconfirmed_reason():
    """1단계 재시도 뒤에도 context가 미확인인 경험은 '새로 반영할 사실 없음'으로 숨기지 않는다."""
    sources = await prepared("pay", "auto")
    assign_calls = 0

    def assign(payload):
        nonlocal assign_calls
        assign_calls += 1
        pay_exp = next(e for e in payload["experiences"] if e["candidate_id"] == "pay")
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": "pay",
                    "statement": "결제 오류 해결",
                    "source_refs": [pay_exp["quotes"][0]["source_ref"]],
                }
            ],
            "unused": [
                {
                    "candidate_id": "pay",
                    "source_ref": c["source_ref"],
                    "reason": "other_experience",
                }
                for c in pay_exp["context"]
            ],
        }

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "episode": "ep1",
                    "content": "결제 오류 해결",
                    "fact_ids": ["f1"],
                }
            ]
        }

    result = await run(FakeModel(assign, write), sources)
    plan = result.data["plan"]
    assert assign_calls == 2
    assert plan["status"] == "planned"
    assert plan["skipped"] == [
        {
            "candidate_id": "auto",
            "reason": "일부 원문이 이 경험의 내용인지 판단하지 못했습니다.",
        }
    ]


@pytest.mark.asyncio
async def test_assign_retries_with_drop_reason_when_candidate_facts_are_all_dropped():
    """한 경험의 사실이 근거 검증에서 모두 제외되면 사유를 알려 1회 보정한다."""
    sources = await prepared("pay", "auto")
    assign_calls = []

    def assign(payload):
        assign_calls.append(payload)
        pay_exp = next(e for e in payload["experiences"] if e["candidate_id"] == "pay")
        auto_exp = next(e for e in payload["experiences"] if e["candidate_id"] == "auto")
        if len(assign_calls) == 1:
            return {
                "status": "ok",
                "facts": [
                    {
                        "fact_id": "f1",
                        "candidate_id": "pay",
                        "statement": "결제 오류 99건 해결",
                        "source_refs": [pay_exp["quotes"][0]["source_ref"]],
                    },
                    {
                        "fact_id": "f2",
                        "candidate_id": "auto",
                        "statement": "검수 업무 자동화로 하루 2시간 절감",
                        "source_refs": [auto_exp["quotes"][0]["source_ref"]],
                    },
                ],
                "unused": [
                    {
                        "candidate_id": exp["candidate_id"],
                        "source_ref": c["source_ref"],
                        "reason": "other_experience",
                    }
                    for exp in (pay_exp, auto_exp)
                    for c in exp["context"]
                ],
            }
        problems = " ".join(payload.get("problems", ()))
        assert "pay" in problems and "99" in problems
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": "pay",
                    "statement": "결제 오류 해결",
                    "source_refs": [pay_exp["quotes"][0]["source_ref"]],
                }
            ],
            "unused": [
                {
                    "candidate_id": "pay",
                    "source_ref": c["source_ref"],
                    "reason": "other_experience",
                }
                for c in pay_exp["context"]
            ],
        }

    def write(payload):
        by_cand = {f["candidate_id"]: f["fact_id"] for f in payload["facts"]}
        assert set(by_cand) == {"pay", "auto"}
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.SUMMARY",
                    "episode": "ep1",
                    "content": "결제 오류 해결",
                    "fact_ids": [by_cand["pay"]],
                },
                {
                    "action": "add",
                    "slot_id": "ACHIEVEMENT.QUANTITATIVE",
                    "content": "검수 자동화로 하루 2시간 절감",
                    "fact_ids": [by_cand["auto"]],
                },
            ]
        }

    result = await run(FakeModel(assign, write), sources)
    plan = result.data["plan"]
    assert len(assign_calls) == 2
    assert plan["status"] == "planned"
    assert plan["skipped"] == []
    assert {cid for item in result.draft.items for cid in item["candidate_ids"]} == {"pay", "auto"}


GOOD_FACT = "검수 업무 자동화로 하루 2시간 절감"


def two_answers(first, second):
    """1단계의 첫 답과 재시도 답을 정한다. 각 함수는 auto 경험의 입력을 받는다."""
    calls = []

    def assign(payload):
        calls.append(payload)
        experience = next(e for e in payload["experiences"] if e["candidate_id"] == "auto")
        return (first if len(calls) == 1 else second)(experience)

    return assign, calls


def answer(experience, *statements, judged=False, source="quotes", **fields):
    ref = experience[source][0]["source_ref"]
    return {
        "status": "ok",
        "facts": [
            {"fact_id": f"f{n}", "candidate_id": "auto", "statement": text, "source_refs": [ref]}
            for n, text in enumerate(statements, 1)
        ],
        "unused": [
            {"candidate_id": "auto", "source_ref": c["source_ref"], "reason": "unrelated"}
            for c in (experience["context"] if judged else ())
        ],
        **fields,
    }


def write_each_fact(payload):
    slots = ("ACHIEVEMENT.QUANTITATIVE", "TASK.SUMMARY", "TASK.BASIC.RESULT")
    return {
        "items": [
            {
                "action": "add",
                "slot_id": slot_id,
                "content": fact["statement"],
                "fact_ids": [fact["fact_id"]],
                **({} if slot_id.startswith("ACHIEVEMENT") else {"episode": "ep1"}),
            }
            for slot_id, fact in zip(slots, payload["facts"], strict=False)
        ]
    }


def written_facts(model):
    return [fact["statement"] for fact in model.payloads[-1]["facts"]]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "second",
    [
        lambda e: answer(e, judged=True),
        lambda e: {"status": "failed", "reason": "정리할 수 없습니다."},
        lambda e: {"status": "needs_clarification", "reason": "불명", "question": "언제인가요?"},
        lambda e: answer(
            e, unused=[{"candidate_id": "auto", "source_ref": "없는이름", "reason": "x"}]
        ),
        lambda e: answer(e, "매출 100억 달성"),
    ],
    ids=["context_only", "failed", "question", "unknown_source", "invented_number"],
)
async def test_assign_retry_never_loses_facts_of_first_answer(second):
    assign, calls = two_answers(lambda e: answer(e, GOOD_FACT), second)
    model = FakeModel(assign, write_each_fact)
    result = await run(model, await prepared("auto"))
    assert len(calls) == 2
    assert written_facts(model) == [GOOD_FACT]
    assert result.data["plan"]["status"] == "planned"


@pytest.mark.asyncio
async def test_assign_retry_adds_new_fact_and_does_not_repeat_the_same_one():
    """재시도 답이 같은 사실을 다시 쓰면 하나로 두고, 새 사실은 더한다."""
    assign, _ = two_answers(
        lambda e: answer(e, GOOD_FACT, "검수 화면 개발"),
        lambda e: answer(e, "검수 업무를 자동화해 하루 2시간 절감", "검수 화면 설계", judged=True),
    )
    model = FakeModel(assign, write_each_fact)
    await run(model, await prepared("auto"))
    assert sorted(written_facts(model)) == sorted(
        ["검수 업무를 자동화해 하루 2시간 절감", "검수 화면 개발", "검수 화면 설계"]
    )
    ids = [fact["fact_id"] for fact in model.payloads[-1]["facts"]]
    assert len(ids) == len(set(ids))


@pytest.mark.asyncio
async def test_assign_retries_when_every_fact_is_dropped():
    assign, calls = two_answers(
        lambda e: answer(e, "검수 자동화로 하루 5시간 절감", judged=True),
        lambda e: answer(e, GOOD_FACT, judged=True),
    )
    result = await run(FakeModel(assign, write_each_fact), await prepared("auto"))
    assert len(calls) == 2 and "5시간" in " ".join(calls[1]["problems"])
    assert result.data["plan"]["status"] == "planned"


@pytest.mark.asyncio
async def test_every_fact_dropped_twice_is_refused_instead_of_no_change():
    invented = "검수 자동화로 하루 5시간 절감"
    for second in (
        lambda e: answer(e, invented, judged=True),
        lambda e: answer(e, judged=True),
    ):
        assign, calls = two_answers(lambda e: answer(e, invented, judged=True), second)
        with pytest.raises(ToolDispatchError, match="원문으로 확인되는 사실이 없습니다"):
            await run(FakeModel(assign), await prepared("auto"))
        assert len(calls) == 2


@pytest.mark.asyncio
async def test_unconfirmed_source_is_announced_only_when_it_remains():
    """일부 원문을 확인하지 못한 채 변경안을 만들면 에이전트가 사용자에게 알릴 수 있게 한다."""
    partial = await run(
        FakeModel(lambda p: answer(p["experiences"][0], GOOD_FACT), write_each_fact),
        await prepared("auto"),
    )
    assert partial.data["plan"]["status"] == "planned" and partial.draft is not None
    assert any("확인하지 못한 원문" in notice for notice in partial.data["notices"])
    assert {item["status"] for item in partial.data["plan"]["coverage"]} - {"confirmed"}
    complete = await run(
        FakeModel(lambda p: answer(p["experiences"][0], GOOD_FACT, judged=True), write_each_fact),
        await prepared("auto"),
    )
    assert not any("확인하지 못한 원문" in notice for notice in complete.data["notices"])


class FilledReader(FakeReader):
    """주요성과 칸까지 다른 경험의 내용이 채워진 활동."""

    async def get_activity_snapshot(self, user_id, activity_id):
        blocks = (
            *BLOCKS,
            row("40", "20", 3, "SECTION_ACHIEVEMENT"),
            row("41", "40", 4, content="결제 실패율 감소", placeholder="정량 성과"),
        )
        return CurrentActivitySnapshot(activity=self.activity, blocks=blocks)


def other_facts(payload):
    """기존 내용과 다른 경험이라고 판단한 경우."""
    return {**auto_facts(payload), "same_episodes": []}


@pytest.mark.asyncio
async def test_other_experience_is_added_beside_filled_category_slot():
    sources = await prepared("auto")

    def write(payload):
        return {"items": [note(slot_id="ACHIEVEMENT.QUANTITATIVE", content="하루 2시간 절감")]}

    result = await run(FakeModel(other_facts, write), sources, reader=FilledReader())
    (item,) = result.draft.items
    assert (item["action"], item["parent_id"], item["content"]) == ("add", "40", "하루 2시간 절감")
    assert item.get("slot_id") is None


@pytest.mark.asyncio
async def test_repeated_overwrite_by_other_experience_becomes_new_blocks():
    sources = await prepared("auto")
    seen = []

    def write(payload):
        seen.append(payload)
        updates = {"b_2": "검수 업무 자동화", "b_3": "검수 시간 절감", "b_5": "하루 2시간 절감"}
        return {
            "items": [
                {"action": "update", "target_alias": alias, "content": text, "fact_ids": ["f1"]}
                for alias, text in updates.items()
            ]
        }

    result = await run(FakeModel(other_facts, write), sources, reader=FilledReader())
    assert "기존 내용이 사라졌습니다" in seen[1]["problems"][0]
    items = {item["content"]: item for item in result.draft.items}
    assert {item["action"] for item in items.values()} == {"add"}
    anchor = items["검수 업무 자동화"]
    assert anchor["parent_id"] == "31" and anchor["slot_id"] == "TASK.SUMMARY"
    assert items["검수 시간 절감"]["parent_item_id"] == anchor["item_id"]
    assert items["하루 2시간 절감"]["parent_id"] == "40"


@pytest.mark.asyncio
async def test_repeated_overwrite_of_same_experience_is_still_refused():
    sources = await prepared("auto")

    def write(payload):
        return {
            "items": [
                {
                    "action": "update",
                    "target_alias": "b_2",
                    "content": "검수 업무 자동화",
                    "fact_ids": ["f1"],
                }
            ]
        }

    with pytest.raises(ToolDispatchError, match="기존 내용이 사라졌습니다"):
        await run(FakeModel(auto_facts, write), sources)


@pytest.mark.asyncio
async def test_aspiration_is_not_saved_as_a_fact():
    sources = await prepared("auto")

    def assign(payload):
        answer = auto_facts(payload)
        wish = {**answer["facts"][0], "fact_id": "f2", "statement": "검수 업무에 기여하고 싶다."}
        return {**answer, "facts": [*answer["facts"], wish]}

    def write(payload):
        assert [fact["fact_id"] for fact in payload["facts"]] == ["f1"]
        return {"items": [note(slot_id="TASK.BASIC.RESULT", anchor_alias="b_2")]}

    result = await run(FakeModel(assign, write), sources)
    assert len(result.draft.items) == 1


@pytest.mark.asyncio
async def test_scholarship_told_with_new_category_is_saved_without_invented_praise():
    message = "‘수상·장학’  카테고리 만들고 성적 우수 장학금 5회 받은 거 정리해줘"
    request = REQUEST.model_copy(update={"user_message": message})
    spoken = SourceEvidence(
        source_id=f"message:{request.message_id}",
        kind="message",
        text=message,
        location={"message_id": request.message_id},
    )
    context = ToolExecutionContext(request, ACTIVITY, "category", (spoken,), DraftState())
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="수상·장학",
            explicit_request={"message_id": str(request.message_id), "quote": message},
        ),
        context,
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )
    target = staged.data["item_id"]
    assert target in staged.data["note"] and spoken.source_id in staged.data["note"]

    class NoCandidates:
        async def extract(self, payload):
            return CandidateBatch(inspected_segment_ids=("segment-1",), candidates=())

    def assign(payload):
        (experience,) = payload["experiences"]
        fact = {
            "fact_id": "f1",
            "candidate_id": experience["candidate_id"],
            "statement": "성적 우수 장학금을 5회 받았다.",
            "source_refs": [experience["quotes"][0]["source_ref"]],
        }
        return {"status": "ok", "facts": [fact]}

    def write(payload):
        texts = ("성적 우수 장학금 5회 수상", "학업에 대한 높은 집중력과 성실함을 바탕으로 수상")
        return {"items": [{"action": "add", "content": text, "fact_ids": ["f1"]} for text in texts]}

    policy = MapPolicy(FakeReader(), FakeCatalog())
    handler = build_organize_handler(
        build_selected_organize_handler(
            TwoStepPlanner(FakeModel(assign, write), policy),
            policy,
            existing_contents=policy.existing_contents,
        ),
        NoCandidates(),
    )
    result = await ToolRegistry({"experience_organize": handler}).execute(
        "experience_organize",
        {
            "instruction": "장학금 정리",
            "source_refs": [spoken.source_id],
            "target_category_item_id": target,
        },
        replace(context, draft=staged.draft),
    )
    category, child = result.draft.items
    assert category["content"] == "수상·장학"
    assert (child["parent_item_id"], child["content"]) == (target, "성적 우수 장학금 5회 수상")


@pytest.mark.asyncio
async def test_custom_category_tells_which_fact_was_left_out():
    sources = await prepared("auto")
    quote = "협업 경험 카테고리를 만들어줘"
    request = REQUEST.model_copy(update={"user_message": quote + ". 그 아래에 정리해줘."})
    staged = stage_category_create(
        BlockEditInput(
            action="create_category",
            parent_id="20",
            content="협업 경험",
            explicit_request={"message_id": "1", "quote": quote},
        ),
        ToolExecutionContext(request, ACTIVITY, "category", (), DraftState()),
        CurrentActivitySnapshot(ACTIVITY, BLOCKS),
    )

    def assign(payload):
        result = auto_facts(payload)
        far = {**result["facts"][0], "fact_id": "f2", "statement": "구성원 갈등 조율"}
        return {**result, "facts": [*result["facts"], far]}

    def write(payload):
        content = payload["facts"][0]["statement"]
        return {"items": [{"action": "add", "content": content, "fact_ids": ["f1"]}]}

    result = await run(
        FakeModel(assign, write),
        sources,
        draft=staged.draft,
        request=request,
        target=staged.data["item_id"],
    )
    assert result.data["plan"]["left_out"] == ["구성원 갈등 조율"]
    assert any("left_out" in notice for notice in result.data["notices"])
