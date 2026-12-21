"""프로그램 설명: 저장 전 변경안 보정(revise_draft)의 제외·교체·의존성 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 제외 의존성·교체 가능 필드·원문 숫자·버전·재호출·저장 요청 변환 검증 [FO-254] |
"""

from dataclasses import replace

import pytest
from pydantic import ValidationError

from features.experience_agent.integrations.contracts import CommitRequest
from features.experience_agent.state import DraftState
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.handler import build_block_edit
from features.experience_agent.tools.block_edit.stage_revise import stage_draft_revise
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import ToolDispatchError
from tests.test_features.test_experience_agent.test_block_edit_delete import scope as delete_scope

_PROOF = {"message_id": "30", "quote": "삭제해줘"}
_ITEMS = (
    {"item_id": "u1", "action": "update", "target_id": "23", "content": "해결: 재시도 3회 구현"},
    {"item_id": "c1", "action": "add", "parent_id": "20", "content": "새 카테고리",
     "placement": "last", "explicit_request": _PROOF},
    {"item_id": "a1", "action": "add", "parent_item_id": "c1", "content": "내용 A"},
    {"item_id": "d1", "action": "delete", "target_id": "25", "explicit_request": _PROOF},
)  # fmt: skip


@pytest.fixture
def scope():
    context, snapshot = delete_scope.__wrapped__()
    return replace(context, draft=DraftState(version=4, items=_ITEMS)), snapshot


def with_message(context, message, call_id="revise-call"):
    return replace(
        context,
        tool_call_id=call_id,
        request=context.request.model_copy(update={"user_message": message}),
    )


def revise(**fields):
    return BlockEditInput.model_validate(
        {"action": "revise_draft", "expected_draft_version": 4, "reason": "사용자 요청", **fields}
    )


def test_removing_parent_requires_its_dependents(scope):
    context, snapshot = scope
    context = with_message(context, "새 카테고리는 빼줘")
    with pytest.raises(ToolDispatchError) as error:
        stage_draft_revise(revise(remove_item_ids=["c1"]), context, snapshot)
    assert error.value.code == "draft_dependency_conflict" and "a1" in error.value.message

    result = stage_draft_revise(revise(remove_item_ids=["c1", "a1"]), context, snapshot)
    assert result.data["status"] == "revised"
    assert [item["item_id"] for item in result.draft.items] == ["u1", "d1"]
    assert result.draft.version == 5 and len(result.draft.edit_call_receipts) == 1
    assert context.draft.items == _ITEMS


def test_replacement_keeps_item_and_changes_only_text(scope):
    context, snapshot = scope
    context = with_message(context, "해결 문장은 재시도 3회 구현 완료로 바꿔줘")
    result = stage_draft_revise(
        revise(replace_item_ids=["u1"], replacement_items=[{"content": "재시도 3회 구현 완료"}]),
        context,
        snapshot,
    )
    assert result.data["replaced"] == [
        {"item_id": "u1", "before": "해결: 재시도 3회 구현", "after": "재시도 3회 구현 완료"}
    ]
    assert result.draft.items[0] == {**_ITEMS[0], "content": "재시도 3회 구현 완료"}
    assert [item["item_id"] for item in result.draft.items] == ["u1", "c1", "a1", "d1"]
    # 고친 변경안도 그대로 메인 서버 저장 요청으로 바뀐다.
    commit = CommitRequest(
        user_id="10",
        request_id=context.request.request_id,
        base_map_version=5,
        activity_id="20",
        base_activity_version=3,
        items=list(result.draft.items),
    )
    assert [item.item_id for item in commit.items] == ["u1", "c1", "a1", "d1"]


@pytest.mark.parametrize(
    "item_id,replacement,code",
    [
        ("u1", {"target_id": "24", "content": "다른 대상"}, "immutable_field"),
        ("a1", {"parent_item_id": "c9"}, "immutable_field"),
        ("d1", {"content": "삭제 대신"}, "replace_not_allowed"),
        ("u1", {"placement": "first"}, "immutable_field"),
        ("u1", {"content": "재시도 7회 구현"}, "unsupported_text"),
        ("u1", {"content": "  "}, "content_required"),
        ("u1", {"content": None}, "content_required"),
        ("c1", {"placement": "after", "after_id": "999"}, "invalid_placement"),
    ],
)
def test_replacement_rejects_unsafe_changes(scope, item_id, replacement, code):
    context, snapshot = scope
    context = with_message(context, "변경안을 고쳐줘")
    with pytest.raises(ToolDispatchError) as error:
        stage_draft_revise(
            revise(replace_item_ids=[item_id], replacement_items=[replacement]), context, snapshot
        )
    assert error.value.code == code


def test_rejects_unknown_item_and_stale_version(scope):
    context, snapshot = scope
    context = with_message(context, "빼줘")
    with pytest.raises(ToolDispatchError) as error:
        stage_draft_revise(revise(remove_item_ids=["x9"]), context, snapshot)
    assert error.value.code == "unknown_item"
    with pytest.raises(ToolDispatchError) as error:
        stage_draft_revise(
            revise(remove_item_ids=["u1"], expected_draft_version=3), context, snapshot
        )
    assert error.value.code == "draft_version_conflict"


def test_input_requires_matching_replacements():
    with pytest.raises(ValidationError):
        revise(replace_item_ids=["u1", "d1"], replacement_items=[{"content": "하나"}])
    with pytest.raises(ValidationError):
        revise(remove_item_ids=["u1", "u1"])
    with pytest.raises(ValidationError):
        BlockEditInput.model_validate({"action": "revise_draft", "remove_item_ids": ["u1"]})


def test_same_call_replays_without_changing_draft(scope):
    context, snapshot = scope
    context = with_message(context, "삭제는 빼줘")
    first = stage_draft_revise(revise(remove_item_ids=["d1"]), context, snapshot)
    again = stage_draft_revise(
        revise(remove_item_ids=["d1"]), replace(context, draft=first.draft), snapshot
    )
    assert again.data["status"] == "already_processed" and again.draft is None


def test_removing_everything_leaves_nothing_to_commit(scope):
    context, snapshot = scope
    context = with_message(context, "전부 빼줘")
    result = stage_draft_revise(revise(remove_item_ids=["u1", "c1", "a1", "d1"]), context, snapshot)
    assert result.draft.items == () and result.data["remaining_items"] == 0


@pytest.mark.asyncio
async def test_registered_handler_dispatches_revise(scope):
    context, snapshot = scope
    context = with_message(context, "삭제는 빼줘")

    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    registry = ToolRegistry({"block_edit": build_block_edit(Reader())})
    result = await registry.execute(
        "block_edit",
        {
            "action": "revise_draft",
            "expected_draft_version": 4,
            "reason": "삭제 취소",
            "remove_item_ids": ["d1"],
        },
        context,
    )
    assert result.data["status"] == "revised" and len(result.draft.items) == 3
