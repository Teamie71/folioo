"""프로그램 설명: 블록·하위 트리 삭제 변경안과 저장 경계 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22
"""

from dataclasses import replace
from uuid import uuid4

import pytest
from langchain_core.messages import AIMessage
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState, EditCallReceipt
from features.experience_agent.integrations.backend import BackendCommitError
from features.experience_agent.integrations.contracts import CommitRequest, CommitResult
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.stage_delete import stage_block_delete
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)


def row(block_id, parent_id, level, kind="CONTENT", content=None, position=0, deletable=True):
    return MapBlockRow(block_id, parent_id, level, kind, position, content, None, True, deletable)


@pytest.fixture
def scope():
    text = "결제 오류 개선 사례를 삭제해줘"
    request = ContextRequest(
        user_id="10",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        message_id=30,
        user_message=text,
    )
    activity = CurrentActivity(
        user_id="10", activity_id="20", name="인턴", activity_version=3, map_version=5
    )
    context = ToolExecutionContext(request, activity, "delete-call", (), DraftState())
    snapshot = CurrentActivitySnapshot(
        activity,
        (
            row("20", "1", 2, "EXPERIENCE", "인턴"),
            row("21", "20", 3, "SECTION_PROBLEM_SOLVING"),
            row("22", "21", 4, content="결제 오류 개선"),
            row("24", "22", 5, content="결과: 실패율 감소", position=1),
            row("23", "22", 5, content="해결: 재시도 구현", position=0),
            row("25", "21", 4, content="다른 사례", position=1),
            row("26", "20", 3, content="협업 경험", position=2),
        ),
    )
    return context, snapshot


def deletion(target_id="22", **overrides):
    return BlockEditInput.model_validate(
        {
            "action": "delete",
            "target_id": target_id,
            "explicit_request": {"message_id": "30", "quote": "결제 오류 개선 사례를 삭제해줘"},
            **overrides,
        }
    )


def test_parent_deletion_stages_one_operation_and_lists_ordered_subtree(scope):
    context, snapshot = scope
    result = stage_block_delete(deletion(), context, snapshot)
    assert result.data["status"] == "staged"
    assert [block["block_id"] for block in result.data["deleted_blocks"]] == ["22", "23", "24"]
    assert [block["content"] for block in result.data["deleted_blocks"]] == [
        "결제 오류 개선",
        "해결: 재시도 구현",
        "결과: 실패율 감소",
    ]
    assert context.draft == DraftState()
    assert result.draft.version == 1 and len(result.draft.edit_call_receipts) == 1
    (item,) = result.draft.items
    assert item["action"] == "delete" and item["target_id"] == "22"
    assert item["explicit_request"] == {"message_id": "30", "quote": context.request.user_message}
    commit = CommitRequest(
        user_id="10",
        request_id=context.request.request_id,
        base_map_version=5,
        activity_id="20",
        base_activity_version=3,
        items=[item],
    )
    assert commit.items[0].target_id == "22"


@pytest.mark.parametrize(
    "target,code",
    [
        ("20", "activity_delete_forbidden"),
        ("21", "protected_category"),
        ("99", "unknown_block"),
    ],
)
def test_activity_default_category_and_unknown_target_are_rejected(scope, target, code):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(deletion(target), context, snapshot)
    assert error.value.code == code and context.draft == DraftState()


def test_user_category_may_be_deleted(scope):
    context, snapshot = scope
    message = "협업 경험 카테고리를 삭제해줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = deletion("26", explicit_request={"message_id": "30", "quote": message})
    assert stage_block_delete(args, context, snapshot).data["status"] == "staged"


@pytest.mark.parametrize("kind,deletable", [("SECTION_TASK", True), ("CONTENT", False)])
def test_protected_descendant_prevents_whole_delete(scope, kind, deletable):
    context, snapshot = scope
    rows = tuple(
        replace(block, kind=kind, is_deletable=deletable) if block.block_id == "23" else block
        for block in snapshot.blocks
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(deletion(), context, replace(snapshot, blocks=rows))
    assert error.value.code == "protected_descendant"
    assert context.draft == DraftState()


def test_deletion_requires_matching_request_and_current_version(scope):
    context, snapshot = scope
    with pytest.raises(ValidationError):
        BlockEditInput(action="delete", target_id="22")
    for proof in (
        {"message_id": "31", "quote": context.request.user_message},
        {"message_id": "30", "quote": "다른 요청"},
    ):
        with pytest.raises(ToolDispatchError) as error:
            stage_block_delete(deletion(explicit_request=proof), context, snapshot)
        assert error.value.code == "invalid_request_evidence"
    changed = replace(
        snapshot, activity=snapshot.activity.model_copy(update={"activity_version": 4})
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(deletion(), context, changed)
    assert error.value.code == "version_conflict"


def test_negated_request_does_not_stage_deletion(scope):
    context, snapshot = scope
    message = "결제 오류 사례를 삭제하지 말아줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    arguments = deletion(explicit_request={"message_id": "30", "quote": message})
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(arguments, context, snapshot)
    assert error.value.code == "request_intent_unclear" and context.draft == DraftState()


def test_unrelated_work_is_preserved_and_obsolete_subtree_edits_are_reported(scope):
    context, snapshot = scope
    unrelated = {"item_id": "other", "action": "update", "target_id": "25", "content": "유지"}
    old_update = {
        "item_id": "old",
        "action": "update",
        "target_id": "23",
        "content": "새 해결 내용",
    }
    old_delete = {"item_id": "child-delete", "action": "delete", "target_id": "24"}
    receipt = EditCallReceipt(item_id="old", fingerprint="a" * 64)
    draft = DraftState(
        version=3, items=(unrelated, old_update, old_delete), edit_call_receipts=(receipt,)
    )
    result = stage_block_delete(deletion(), replace(context, draft=draft), snapshot)
    assert result.draft.items[0] == unrelated
    assert [item["action"] for item in result.draft.items] == ["update", "delete"]
    assert result.data["superseded_item_ids"] == ["child-delete", "old"]
    assert result.data["deleted_blocks"][1]["content"] == "새 해결 내용"
    assert result.draft.edit_call_receipts[0] == receipt
    assert draft.items == (unrelated, old_update, old_delete)


def test_existing_ancestor_deletion_is_not_duplicated(scope):
    context, snapshot = scope
    existing = {"item_id": "old-delete", "action": "delete", "target_id": "22"}
    draft = DraftState(version=1, items=(existing,))
    result = stage_block_delete(deletion("23"), replace(context, draft=draft), snapshot)
    assert result.data["status"] == "already_staged" and result.data["item_id"] == "old-delete"
    assert result.draft.items == (existing,) and result.draft.version == 2


def test_duplicate_call_does_not_add_second_delete(scope):
    context, snapshot = scope
    first = stage_block_delete(deletion(), context, snapshot)
    replay = stage_block_delete(deletion(), replace(context, draft=first.draft), snapshot)
    assert replay.data["status"] == "already_processed" and replay.draft is None
    assert replay.data["target_pending_delete"] is True
    assert replay.data["covering_item_id"] == first.data["item_id"]
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(deletion("23"), replace(context, draft=first.draft), snapshot)
    assert error.value.code == "duplicate_call_conflict"


def test_replayed_child_delete_reports_current_covering_parent(scope):
    context, snapshot = scope
    message = "결제 오류 개선 사례와 재시도 구현을 삭제해줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    proof = {"message_id": "30", "quote": message}
    parent = stage_block_delete(deletion("22", explicit_request=proof), context, snapshot)
    child_context = replace(context, tool_call_id="child", draft=parent.draft)
    args = deletion("23", explicit_request=proof)
    child = stage_block_delete(args, child_context, snapshot)
    assert child.data["status"] == "already_staged"
    assert child.data["item_id"] == parent.data["item_id"]

    replay_context = replace(child_context, draft=child.draft)
    replay = stage_block_delete(args, replay_context, snapshot)
    assert replay.data["status"] == "already_processed"
    assert replay.data["item_present"] is False
    assert replay.data["target_pending_delete"] is True
    assert replay.data["covering_item_id"] == parent.data["item_id"]
    assert replay.draft is None

    # 삭제안이 이후 제외되면 과거 처리 기록이 아니라 현재 상태를 알려준다.
    cancelled = child.draft.model_copy(update={"items": (), "version": child.draft.version + 1})
    replay_after_cancel = stage_block_delete(
        args, replace(child_context, draft=cancelled), snapshot
    )
    assert replay_after_cancel.data["target_pending_delete"] is False
    assert replay_after_cancel.data["covering_item_id"] is None


def test_replayed_delete_reports_replacement_covering_parent(scope):
    context, snapshot = scope
    message = "재시도 구현과 결제 오류 개선 사례를 삭제해줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    proof = {"message_id": "30", "quote": message}
    child_args = deletion("23", explicit_request=proof)
    child = stage_block_delete(child_args, context, snapshot)
    parent = stage_block_delete(
        deletion("22", explicit_request=proof),
        replace(context, tool_call_id="parent", draft=child.draft),
        snapshot,
    )
    replay = stage_block_delete(child_args, replace(context, draft=parent.draft), snapshot)
    assert replay.data["item_present"] is False
    assert replay.data["target_pending_delete"] is True
    assert replay.data["covering_item_id"] == parent.data["item_id"]


@pytest.mark.parametrize(
    "item,code",
    [
        (
            {"item_id": "add", "action": "add", "parent_id": "22", "content": "신규"},
            "draft_add_conflict",
        ),
        (
            {"item_id": "m", "action": "move", "target_id": "23", "parent_id": "26"},
            "draft_move_conflict",
        ),
        (
            {"item_id": "m", "action": "move", "target_id": "25", "parent_id": "22"},
            "draft_move_conflict",
        ),
    ],
)
def test_conflicting_planned_add_or_move_is_rejected(scope, item, code):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(
            deletion(), replace(context, draft=DraftState(version=1, items=(item,))), snapshot
        )
    assert error.value.code == code


def test_unrelated_move_is_preserved(scope):
    context, snapshot = scope
    move = {"item_id": "m", "action": "move", "target_id": "25", "parent_id": "26"}
    result = stage_block_delete(
        deletion(), replace(context, draft=DraftState(version=1, items=(move,))), snapshot
    )
    assert result.draft.items[0] == move


def test_referenced_superseded_operation_is_not_discarded(scope):
    context, snapshot = scope
    draft = DraftState(
        version=1,
        items=(
            {"item_id": "old", "action": "update", "target_id": "23", "content": "변경"},
            {"item_id": "dependent", "action": "add", "parent_item_id": "old", "content": "연결"},
        ),
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_delete(deletion(), replace(context, draft=draft), snapshot)
    assert error.value.code == "draft_dependency_conflict"


@pytest.mark.parametrize("rejected", [False, True])
@pytest.mark.asyncio
async def test_staged_delete_through_shared_commit_reports_real_result(
    open_saver, repo, user_id, rejected
):
    text = "결제 오류 개선 사례를 삭제해줘"
    turn = await new_turn(repo, user_id, text)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "delete",
                    "name": "block_edit",
                    "args": {
                        "action": "delete",
                        "target_id": "202",
                        "explicit_request": {"message_id": str(message.id), "quote": text},
                    },
                }
            ],
        )

    async def handler(args, context):
        snapshot = CurrentActivitySnapshot(
            context.activity,
            (
                row("200", "1", 2, "EXPERIENCE", context.activity.name),
                row("201", "200", 3, "SECTION_PROBLEM_SOLVING"),
                row("202", "201", 4, content="결제 오류 개선"),
                row("203", "202", 5, content="재시도 구현"),
            ),
        )
        return stage_block_delete(args, context, snapshot)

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
                        "block_id": "202",
                        "path": "인턴",
                        "action": "delete",
                    }
                ],
            )

        async def get_commit(self, request_id):
            raise AssertionError("확정된 저장 결과는 재조회하지 않습니다")

    committer = Committer()
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([choose, AIMessage(content="삭제 변경안을 준비했어요.")]),
            tools=ToolRegistry({"block_edit": handler}),
            committer=committer,
        ).run(turn)
    assert len(committer.sent) == 1
    item = committer.sent[0]["items"][0]
    assert item.action == "delete" and item.target_id == "202"
    assert item.explicit_request.quote == text
    if rejected:
        assert result.status == "failed" and result.code == "commit_rejected"
        assert result.request.committed_version is None
        assert result.message.ai_responses != ["삭제 변경안을 준비했어요."]
    else:
        assert result.status == "completed" and result.request.committed_version == 43
