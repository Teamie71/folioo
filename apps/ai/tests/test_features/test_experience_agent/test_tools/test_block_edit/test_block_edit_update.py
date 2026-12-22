"""프로그램 설명: 활동명·블록 내용 수정 변경안과 공통 저장 계약 검증

작성자: 최진혁
최초 작성일: 2026.12.22
"""

from dataclasses import replace
from uuid import uuid4

import pytest
from langchain_core.messages import AIMessage
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.backend import BackendCommitError
from features.experience_agent.integrations.contracts import CommitRequest, CommitResult
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.stage_update import (
    stage_activity_rename,
    stage_block_update,
)
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)


def row(block_id, parent, level, kind, content, editable=True):
    return MapBlockRow(block_id, parent, level, kind, 0, content, None, editable, True)


@pytest.fixture
def scope():
    text = "활동 이름을 결제 시스템 개선으로 바꿔줘"
    request = ContextRequest(
        user_id="10",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        message_id=30,
        user_message=text,
    )
    activity = CurrentActivity(
        user_id="10", activity_id="20", name="커머스 리뉴얼", activity_version=3, map_version=5
    )
    context = ToolExecutionContext(request, activity, "call-1", (), DraftState())
    snapshot = CurrentActivitySnapshot(
        activity,
        (
            row("20", "1", 2, "EXPERIENCE", "커머스 리뉴얼"),
            row("21", "20", 3, "SECTION_ACHIEVEMENT", None, False),
            row("22", "21", 4, "CONTENT", "결제 성공률 10% 개선"),
            row("23", "20", 3, "CONTENT", "협업 경험"),
            row("24", "23", 4, "CONTENT", "잠긴 내용", False),
        ),
    )
    return context, snapshot


def rename(content="결제 시스템 개선", **kw):
    return BlockEditInput.model_validate(
        {
            "action": "rename_activity",
            "target_id": "20",
            "content": content,
            "explicit_request": {
                "message_id": "30",
                "quote": "활동 이름을 결제 시스템 개선으로 바꿔줘",
            },
            **kw,
        }
    )


def update(target="22", content="결제 성공률 8% 개선", **kw):
    return BlockEditInput(action="update", target_id=target, content=content, **kw)


def test_rename_stages_update_with_evidence_and_does_not_mutate_input(scope):
    context, snapshot = scope
    result = stage_activity_rename(rename(), context, snapshot)
    assert result.data["status"] == "staged"
    assert (result.data["before"], result.data["after"]) == ("커머스 리뉴얼", "결제 시스템 개선")
    assert context.draft == DraftState()
    assert result.draft.version == 1 and len(result.draft.edit_call_receipts) == 1
    (item,) = result.draft.items
    assert item["action"] == "update" and item["target_id"] == "20"
    assert item["explicit_request"] == {"message_id": "30", "quote": context.request.user_message}
    request = CommitRequest(
        user_id="10",
        request_id=context.request.request_id,
        base_map_version=5,
        activity_id="20",
        base_activity_version=3,
        items=[item],
    )
    assert request.items[0].content == "결제 시스템 개선"


@pytest.mark.parametrize(
    "message,accepted",
    [
        ("커머스 리뉴얼을 결제 시스템 개선으로 바꿔줘", True),
        ("협업 경험만 결제 시스템 개선으로 바꿔줘", False),
    ],
)
def test_rename_evidence_must_point_at_activity(scope, message, accepted):
    """블록 이름을 바꾸라는 말이 활동 이름 변경으로 들어오면 확인을 요청한다."""
    context, snapshot = scope
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = rename(explicit_request={"message_id": "30", "quote": message})
    if accepted:
        assert stage_activity_rename(args, context, snapshot).data["status"] == "staged"
        return
    with pytest.raises(ToolDispatchError) as error:
        stage_activity_rename(args, context, snapshot)
    assert error.value.code == "request_intent_unclear" and "update" in error.value.message


@pytest.mark.parametrize("target", ["22", "23"])
def test_update_accepts_text_block_and_user_category(scope, target):
    context, snapshot = scope
    result = stage_block_update(update(target=target), context, snapshot)
    assert result.data["status"] == "staged"
    assert result.draft.items[0]["target_id"] == target


@pytest.mark.parametrize(
    "target,code",
    [
        ("20", "activity_update_forbidden"),
        ("21", "protected_category"),
        ("24", "not_editable"),
        ("99", "unknown_block"),
    ],
)
def test_rejects_activity_protected_uneditable_and_other_activity(scope, target, code):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        stage_block_update(update(target=target), context, snapshot)
    assert error.value.code == code and context.draft == DraftState()


def test_rename_requires_user_request_and_limits_utf16_length(scope):
    context, snapshot = scope
    with pytest.raises(ValidationError):
        rename(content="😀" * 11)
    with pytest.raises(ValidationError):
        update(content="😀" * 251)
    assert rename(content="😀" * 10).content == "😀" * 10
    assert update(content="😀" * 250).content == "😀" * 250
    with pytest.raises(ToolDispatchError):
        stage_activity_rename(
            rename(explicit_request={"message_id": "31", "quote": "바꿔줘"}), context, snapshot
        )


def test_preserves_other_items_and_replaces_same_target_once(scope):
    context, snapshot = scope
    existing = (
        {"item_id": "other", "action": "update", "target_id": "23", "content": "협업"},
        {"item_id": "old", "action": "update", "target_id": "22", "content": "이전 변경"},
    )
    context = replace(context, draft=DraftState(version=2, items=existing))
    result = stage_block_update(update(), context, snapshot)
    assert result.data["before"] == "이전 변경"
    assert result.draft.version == 3
    assert result.draft.items[0] == existing[0]
    assert result.draft.items[1]["content"] == "결제 성공률 8% 개선"
    assert context.draft.items == existing


def test_replay_does_not_stage_again_even_if_item_was_removed(scope):
    context, snapshot = scope
    first = stage_block_update(update(), context, snapshot)
    same = replace(context, draft=first.draft)
    replay = stage_block_update(update(), same, snapshot)
    assert replay.data["status"] == "already_processed" and replay.draft is None
    removed = replace(
        same, draft=DraftState(version=2, edit_call_receipts=first.draft.edit_call_receipts)
    )
    replay_removed = stage_block_update(update(), removed, snapshot)
    assert replay_removed.data["item_present"] is False and replay_removed.draft is None
    with pytest.raises(ToolDispatchError) as error:
        stage_block_update(update(content="다른 내용"), same, snapshot)
    assert error.value.code == "duplicate_call_conflict"


def test_unchanged_and_unstaged_never_claim_a_saved_change(scope):
    context, snapshot = scope
    unchanged = stage_block_update(update(content="결제 성공률 10% 개선"), context, snapshot)
    assert unchanged.data["status"] == "unchanged" and not unchanged.draft.items
    first = stage_block_update(update(), context, snapshot)
    second_context = replace(context, tool_call_id="call-2", draft=first.draft)
    cancelled = stage_block_update(update(content="결제 성공률 10% 개선"), second_context, snapshot)
    assert cancelled.data["status"] == "unstaged" and not cancelled.draft.items
    assert len(cancelled.draft.edit_call_receipts) == 2


def test_pending_ancestor_delete_and_draft_dependencies_are_rejected(scope):
    context, snapshot = scope
    deleting = DraftState(
        version=1, items=({"item_id": "d", "action": "delete", "target_id": "21"},)
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_update(update(), replace(context, draft=deleting), snapshot)
    assert error.value.code == "target_pending_delete"
    dependent = DraftState(
        version=1,
        items=(
            {"item_id": "u", "action": "update", "target_id": "22", "content": "이전"},
            {"item_id": "child", "action": "add", "parent_item_id": "u", "content": "연결"},
        ),
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_update(update(), replace(context, draft=dependent), snapshot)
    assert error.value.code == "draft_dependency_conflict"


@pytest.mark.parametrize("rejected", [False, True])
@pytest.mark.parametrize("action", ["rename_activity", "update"])
@pytest.mark.asyncio
async def test_staged_update_then_shared_commit_reports_actual_result(
    open_saver, repo, user_id, rejected, action
):
    message_text = (
        "활동 이름을 결제 개선으로 바꿔줘" if action == "rename_activity" else "10%를 8%로 바꿔줘"
    )
    target_id = "200" if action == "rename_activity" else "202"
    content = "결제 개선" if action == "rename_activity" else "결제 성공률 8% 개선"
    turn = await new_turn(repo, user_id, message_text)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        args = {"action": action, "target_id": target_id, "content": content}
        if action == "rename_activity":
            args["explicit_request"] = {"message_id": str(message.id), "quote": message_text}
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "edit",
                    "name": "block_edit",
                    "args": args,
                }
            ],
        )

    async def handler(args, context):
        snapshot = CurrentActivitySnapshot(
            context.activity,
            (
                row("200", "1", 2, "EXPERIENCE", context.activity.name),
                row("201", "200", 3, "SECTION_ACHIEVEMENT", None, False),
                row("202", "201", 4, "CONTENT", "결제 성공률 10% 개선"),
            ),
        )
        return (stage_activity_rename if action == "rename_activity" else stage_block_update)(
            args, context, snapshot
        )

    class Committer:
        def __init__(self):
            self.sent = []

        async def commit(self, **kwargs):
            self.sent.append(kwargs)
            if rejected:
                raise BackendCommitError(
                    422,
                    {
                        "details": {
                            "item_id": kwargs["items"][0].item_id,
                            "code": "INVALID",
                            "reason": "거절",
                            "required_condition": "유효",
                            "recovery": "repair",
                        }
                    },
                )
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
                        "item_id": kwargs["items"][0].item_id,
                        "block_id": target_id,
                        "path": "인턴",
                        "action": "update",
                    }
                ],
            )

        async def get_commit(self, request_id):
            raise AssertionError("결과가 확정된 요청은 저장 여부를 다시 조회하지 않습니다")

    committer = Committer()
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([choose, AIMessage(content="변경안을 준비했어요.")]),
            tools=ToolRegistry({"block_edit": handler}),
            committer=committer,
        ).run(turn)
    assert len(committer.sent) == 1
    item = committer.sent[0]["items"][0]
    assert item.target_id == target_id and item.content == content
    if action == "rename_activity":
        assert item.explicit_request.quote == message_text
    else:
        assert item.explicit_request is None
    if rejected:
        assert result.status == "failed" and result.code == "commit_rejected"
        assert result.request.committed_version is None
        assert result.message.ai_responses != ["변경안을 준비했어요."]
    else:
        assert result.status == "completed" and result.request.committed_version == 43


SENTENCE = "YOLO로 알약 검출, ResNet50으로 유사 알약 분류해 정확도 99.4% 달성, 상담 챗봇 설계"


def _long_scope(scope, message):
    context, snapshot = scope
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    blocks = tuple(
        replace(block, content=SENTENCE) if block.block_id == "22" else block
        for block in snapshot.blocks
    )
    return context, replace(snapshot, blocks=blocks)


def test_old_text_changes_only_that_part(scope):
    context, snapshot = _long_scope(scope, "정확도를 '95%'로 바꿔줘")
    result = stage_block_update(update(content="95%", old_text="99.4%"), context, snapshot)
    assert result.data["after"] == SENTENCE.replace("99.4%", "95%")
    assert "note" not in result.data


@pytest.mark.parametrize("whole", [False, True])
def test_words_user_did_not_mention_are_kept(scope, whole):
    context, snapshot = _long_scope(
        scope, "99.4% 들어간 문장을 '알약 분류 정확도 99.4% 달성'으로 바꿔줘"
    )
    old, new = "ResNet50으로 유사 알약 분류해 정확도 99.4% 달성", "알약 분류 정확도 99.4% 달성"
    args = (
        update(content=SENTENCE.replace(old, new)) if whole else update(content=new, old_text=old)
    )
    result = stage_block_update(args, context, snapshot)
    assert result.data["after"] == SENTENCE.replace(old, "ResNet50으로 유사 " + new)
    assert "ResNet50으로 유사" in result.data["note"]


def test_requested_removal_and_whole_replacement_are_not_restored(scope):
    old, new = "ResNet50으로 유사 알약 분류해", "알약 분류해"
    context, snapshot = _long_scope(scope, "앞부분은 빼고 '알약 분류해'로 바꿔줘")
    result = stage_block_update(update(content=new, old_text=old), context, snapshot)
    assert result.data["after"] == SENTENCE.replace(old, new)

    context, snapshot = _long_scope(scope, "그 문장을 '상담 챗봇 설계'로 바꿔줘")
    result = stage_block_update(update(content="상담 챗봇 설계"), context, snapshot)
    assert result.data["after"] == "상담 챗봇 설계"


@pytest.mark.parametrize(
    "old_text,content,code",
    [
        ("없는 말", "새 말", "old_text_mismatch"),
        ("알약", "약", "old_text_mismatch"),
        ("YOLO로 알약 검출", SENTENCE.replace("YOLO로", "YOLO11로"), "content_repeats_sentence"),
        ("상담 챗봇", "가" * 490, "content_too_long"),
    ],
)
def test_wrong_old_text_is_rejected_with_reason(scope, old_text, content, code):
    context, snapshot = _long_scope(scope, "문장을 고쳐줘")
    with pytest.raises(ToolDispatchError) as error:
        stage_block_update(update(content=content, old_text=old_text), context, snapshot)
    assert error.value.code == code


def test_unchanged_result_tells_how_to_retry(scope):
    context, snapshot = _long_scope(scope, "문장을 고쳐줘")
    result = stage_block_update(update(content=SENTENCE), context, snapshot)
    assert result.data["status"] == "unchanged" and "old_text" in result.data["note"]


def test_old_text_is_only_for_update():
    with pytest.raises(ValidationError, match="old_text"):
        rename(old_text="커머스")


@pytest.mark.parametrize("whole", [False, True])
def test_spoken_shortening_is_applied_when_text_is_left_as_is(scope, whole):
    context, snapshot = _long_scope(scope, "유사 알약 분류해를 알약 분류해로 바꿔줘")
    old = SENTENCE if whole else "유사 알약 분류해"
    result = stage_block_update(update(content=old, old_text=old), context, snapshot)
    assert result.data["after"] == SENTENCE.replace("유사 알약", "알약")


@pytest.mark.parametrize("whole", [False, True])
def test_missing_part_of_spoken_new_text_is_filled_in(scope, whole):
    context, snapshot = _long_scope(scope, "정확도 99.4%를 알약 분류 정확도 99.4%로 바꿔줘")
    wrong = "정확도 99.4 %"
    args = (
        update(content=SENTENCE.replace("정확도 99.4%", wrong))
        if whole
        else update(content=wrong, old_text="정확도 99.4%")
    )
    result = stage_block_update(args, context, snapshot)
    assert result.data["after"] == SENTENCE.replace("정확도 99.4%", "알약 분류 정확도 99.4%")
    assert "알약 분류 정확도 99.4%" in result.data["note"]
