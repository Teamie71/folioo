"""프로그램 설명: 블록 편집 공통 범위·버전·요청 근거·재전송 검사

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22
"""

from dataclasses import replace
from uuid import uuid4

import pytest

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import record_edit_call, validate_edit
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext


def block(block_id, parent_id, level, kind="CONTENT"):
    return MapBlockRow(block_id, parent_id, level, kind, 0, None, None, True, True)


@pytest.fixture
def scope():
    request = ContextRequest(
        user_id="10",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        message_id=30,
        user_message="활동 이름을 결제 개선으로 바꿔줘",
    )
    activity = CurrentActivity(
        user_id="10", activity_id="20", name="기존 이름", activity_version=3, map_version=5
    )
    context = ToolExecutionContext(request, activity, "call-1", (), DraftState())
    snapshot = CurrentActivitySnapshot(
        activity,
        (
            block("20", "1", 2, "EXPERIENCE"),
            block("21", "20", 3, "SECTION_TASK"),
            block("22", "21", 4),
        ),
    )
    return context, snapshot


def rename(**changes):
    return BlockEditInput.model_validate(
        {
            "action": "rename_activity",
            "target_id": "20",
            "content": "결제 개선",
            "explicit_request": {"message_id": "30", "quote": "활동 이름을 결제 개선으로 바꿔줘"},
            **changes,
        }
    )


def test_valid_snapshot_and_current_message_are_accepted(scope):
    context, snapshot = scope
    result = validate_edit(rename(), context, snapshot)
    assert set(result.blocks) == {"20", "21", "22"}
    assert not result.replayed
    assert context.draft == DraftState()


@pytest.mark.parametrize(
    "field,value",
    [("user_id", "11"), ("activity_id", "24"), ("activity_version", 4), ("map_version", 6)],
)
def test_changed_scope_or_snapshot_version_is_rejected(scope, field, value):
    context, snapshot = scope
    snapshot = replace(snapshot, activity=snapshot.activity.model_copy(update={field: value}))
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(rename(), context, snapshot)
    assert error.value.code in {"activity_scope_mismatch", "version_conflict"}


@pytest.mark.parametrize(
    "proof",
    [
        {"message_id": "31", "quote": "활동 이름을 결제 개선으로 바꿔줘"},
        {"message_id": "30", "quote": "결제 삭제해줘"},
    ],
)
def test_wrong_message_or_quote_is_rejected(scope, proof):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(rename(explicit_request=proof), context, snapshot)
    assert error.value.code == "invalid_request_evidence"


@pytest.mark.parametrize(
    "blocks",
    [
        (block("21", "20", 3),),
        (block("20", "1", 2), block("20", "1", 2)),
        (block("20", "1", 2), block("22", "99", 4)),
        (block("20", "1", 2), block("22", "20", 4)),
    ],
)
def test_invalid_snapshot_tree_is_rejected(scope, blocks):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(rename(), context, replace(snapshot, blocks=blocks))
    assert error.value.code == "invalid_activity_snapshot"


def test_unknown_target_and_draft_version_are_rejected(scope):
    context, snapshot = scope
    update = BlockEditInput(action="update", target_id="99", content="새 내용")
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(update, context, snapshot)
    assert error.value.code == "unknown_block"
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(rename(expected_draft_version=1), context, snapshot)
    assert error.value.code == "draft_version_conflict"


def test_same_call_replay_is_identified_and_changed_input_is_rejected(scope):
    context, snapshot = scope
    arguments = rename(expected_draft_version=0)
    first = validate_edit(arguments, context, snapshot)
    item = {"item_id": first.item_id, "action": "update", "content": "결제 개선"}
    recorded = record_edit_call(DraftState(version=1, items=(item,)), first)
    next_context = replace(context, draft=recorded)
    replay = validate_edit(arguments, next_context, snapshot)
    assert replay.item_id == first.item_id and replay.replayed and replay.item_still_present
    assert replay.item_unchanged is True
    changed = replace(
        next_context,
        draft=DraftState(
            version=2,
            items=({**item, "content": "다른 이름"},),
            edit_call_receipts=recorded.edit_call_receipts,
        ),
    )
    changed_replay = validate_edit(arguments, changed, snapshot)
    assert changed_replay.replayed and changed_replay.item_unchanged is False
    removed = replace(
        next_context,
        draft=DraftState(
            version=2,
            items=(),
            edit_call_receipts=recorded.edit_call_receipts,
        ),
    )
    replay_removed = validate_edit(arguments, removed, snapshot)
    assert replay_removed.replayed and not replay_removed.item_still_present
    assert replay_removed.item_unchanged is False
    restored = DraftState.model_validate_json(removed.draft.model_dump_json())
    assert validate_edit(arguments, replace(removed, draft=restored), snapshot).replayed
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(rename(content="다른 이름", expected_draft_version=0), next_context, snapshot)
    assert error.value.code == "duplicate_call_conflict"
    other = validate_edit(rename(), replace(context, tool_call_id="call-2"), snapshot)
    assert other.item_id != first.item_id


@pytest.mark.parametrize(
    "message",
    [
        "활동 이름을 결제 개선으로 바꿔줘",
        "삭제하지 말아줘",
        "삭제하면 어떻게 돼?",
        "이 사례를 삭제해도 돼?",
        '사용자가 "삭제해줘"라고 말한 사례를 정리해줘',
        "삭제해줘라는 문구를 정리해줘",
        "삭제해줘. 아니, 삭제하지 마",
        "결제 오류 사례를 지우지 마",
    ],
)
def test_delete_requires_matching_clear_user_request(scope, message):
    context, snapshot = scope
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    arguments = BlockEditInput(
        action="delete",
        target_id="22",
        explicit_request={"message_id": "30", "quote": message},
    )
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(arguments, context, snapshot)
    assert error.value.code == "request_intent_unclear"


@pytest.mark.parametrize("name", ["취소 사유", "사용 방법"])
def test_quoted_target_name_is_not_read_as_ambiguous_wording(scope, name):
    """따옴표 안 대상 이름의 '취소'·'방법'은 지시가 아니다. 실제 부정은 계속 막는다."""
    context, snapshot = scope
    for message, accepted in ((f'"{name}" 카테고리를 만들어줘', True),
                              (f'"{name}" 카테고리는 만들지 말아줘', False)):  # fmt: skip
        ctx = replace(context, request=context.request.model_copy(update={"user_message": message}))
        arguments = BlockEditInput(
            action="create_category",
            parent_id="20",
            content=name,
            explicit_request={"message_id": "30", "quote": message},
        )
        if accepted:
            validate_edit(arguments, ctx, snapshot)
            continue
        with pytest.raises(ToolDispatchError) as error:
            validate_edit(arguments, ctx, snapshot)
        assert error.value.code == "request_intent_unclear"


def test_quote_cannot_hide_that_request_words_were_inside_reported_speech(scope):
    context, snapshot = scope
    message = '사용자가 "삭제해줘"라고 말한 사례를 정리해줘'
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    arguments = BlockEditInput(
        action="delete",
        target_id="22",
        explicit_request={"message_id": "30", "quote": "삭제해줘"},
    )
    with pytest.raises(ToolDispatchError) as error:
        validate_edit(arguments, context, snapshot)
    assert error.value.code == "request_intent_unclear"


@pytest.mark.parametrize(
    "action,message,values",
    [
        ("delete", "결제 오류 사례를 삭제해줘", {"target_id": "22"}),
        ("move", "검색 개선을 뒤로 옮겨줘", {"target_id": "22", "parent_id": "21"}),
        (
            "create_category",
            "협업 경험 카테고리를 만들어줘",
            {"parent_id": "20", "content": "협업 경험"},
        ),
        (
            "create_category",
            "할 일 카테고리를 만들어줘",
            {"parent_id": "20", "content": "할 일"},
        ),
        (
            "rename_activity",
            "활동 이름을 결제 개선으로 바꿔줘",
            {"target_id": "20", "content": "결제 개선"},
        ),
    ],
)
def test_explicit_requests_are_accepted(scope, action, message, values):
    context, snapshot = scope
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    arguments = BlockEditInput(
        action=action,
        explicit_request={"message_id": "30", "quote": message},
        **values,
    )
    assert not validate_edit(arguments, context, snapshot).replayed


def test_another_request_cannot_reuse_the_same_call_identity(scope):
    context, snapshot = scope
    other = replace(context, request=context.request.model_copy(update={"request_id": uuid4()}))
    assert (
        validate_edit(rename(), context, snapshot).item_id
        != validate_edit(rename(), other, snapshot).item_id
    )
