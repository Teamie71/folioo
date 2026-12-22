"""프로그램 설명: 블록 이동 변경안과 기존 변경안의 합성 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 이동 위치·보호·깊이·기존 변경안 검사 [FO-254] |
"""

from dataclasses import replace

import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.backend import BackendCommitError
from features.experience_agent.integrations.contracts import CommitRequest, CommitResult
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.stage_move import stage_block_move
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import ToolDispatchError
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    row,
)
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    scope as delete_scope,
)


@pytest.fixture
def scope():
    context, snapshot = delete_scope.__wrapped__()
    message = "결제 오류 개선을 다른 사례 뒤로 옮겨줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    return context, snapshot


def move(target="22", parent="21", placement="last", after=None):
    return BlockEditInput(
        action="move",
        target_id=target,
        parent_id=parent,
        placement=placement,
        after_id=after,
        explicit_request={"message_id": "30", "quote": "결제 오류 개선을 다른 사례 뒤로 옮겨줘"},
    )


@pytest.mark.parametrize(
    "placement,after,expected",
    [
        ("last", None, ["25", "22"]),
        ("after", "25", ["25", "22"]),
    ],
)
def test_placement_and_commit_contract(scope, placement, after, expected):
    context, snapshot = scope
    result = stage_block_move(move(placement=placement, after=after), context, snapshot)
    assert result.data["status"] == "staged"
    assert result.data["before_siblings"] == ["22", "25"]
    assert result.data["after_siblings"] == expected
    assert result.data["before_parent_id"] == result.data["after_parent_id"] == "21"
    assert context.draft == DraftState()
    assert result.draft.version == 1 and len(result.draft.edit_call_receipts) == 1
    commit = CommitRequest(
        user_id="10",
        request_id=context.request.request_id,
        base_map_version=5,
        activity_id="20",
        base_activity_version=3,
        items=result.draft.items,
    )
    assert commit.items[0].action == "move" and commit.items[0].placement == placement


@pytest.mark.parametrize(
    "target,placement,after",
    [("22", "first", None), ("25", "last", None), ("25", "after", "22")],
)
def test_already_at_position_does_not_stage_move(scope, target, placement, after):
    context, snapshot = scope
    args = move(target=target, placement=placement, after=after)
    result = stage_block_move(args, context, snapshot)
    assert result.data["status"] == "unchanged" and result.data["item_id"] is None
    assert result.data["stored_position"]["matches_request"] is True
    assert result.data["draft_position"]["matches_request"] is True
    assert result.data["before_siblings"] == result.data["after_siblings"] == ["22", "25"]
    assert result.draft.items == () and result.draft.version == 1
    assert len(result.draft.edit_call_receipts) == 1
    replay = stage_block_move(args, replace(context, draft=result.draft), snapshot)
    assert replay.data["status"] == "already_processed" and replay.draft is None
    assert replay.data["item_present"] is False
    assert replay.data["stored_position"]["matches_request"] is True
    assert replay.data["draft_position"]["matches_request"] is True
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(
            move(target=target, parent="26"), replace(context, draft=result.draft), snapshot
        )
    assert error.value.code == "duplicate_call_conflict"


def test_unchanged_move_preserves_existing_changes_and_projected_position(scope):
    context, snapshot = scope
    update = {"item_id": "other", "action": "update", "target_id": "25", "content": "유지"}
    earlier = {
        "item_id": "move-other",
        "action": "move",
        "target_id": "25",
        "parent_id": "21",
        "placement": "first",
    }
    draft = DraftState(version=2, items=(update, earlier))
    result = stage_block_move(
        move(target="25", placement="first"), replace(context, draft=draft), snapshot
    )
    assert result.data["status"] == "already_staged"
    assert result.data["stored_position"]["matches_request"] is False
    assert result.data["draft_position"]["matches_request"] is True
    assert result.data["before_siblings"] == result.data["after_siblings"] == ["25", "22"]
    assert result.draft.items == draft.items and result.draft.version == 3
    assert len(result.draft.edit_call_receipts) == 1


def test_pending_move_and_replay_report_actual_and_draft_positions(scope):
    context, snapshot = scope
    args = move(target="25", placement="first")
    first = stage_block_move(args, context, snapshot)
    assert first.data["status"] == "staged"
    assert first.data["stored_position"]["siblings"] == ["22", "25"]
    assert first.data["stored_position"]["matches_request"] is False
    assert first.data["draft_position"]["siblings"] == ["25", "22"]
    assert first.data["draft_position"]["matches_request"] is True

    next_context = replace(context, tool_call_id="second", draft=first.draft)
    second = stage_block_move(args, next_context, snapshot)
    assert second.data["status"] == "already_staged"
    assert "저장" in second.data["position_note"] and "확인되지" in second.data["position_note"]
    assert second.draft.items == first.draft.items
    assert second.data["stored_position"]["matches_request"] is False
    assert second.data["draft_position"]["matches_request"] is True
    replay = stage_block_move(args, replace(next_context, draft=second.draft), snapshot)
    assert replay.data["status"] == "already_processed" and replay.draft is None
    assert replay.data["stored_position"]["matches_request"] is False
    assert replay.data["draft_position"]["matches_request"] is True
    assert "확인되지" in replay.data["position_note"]

    cancelled = second.draft.model_copy(update={"items": (), "version": second.draft.version + 1})
    replay_after_cancel = stage_block_move(args, replace(next_context, draft=cancelled), snapshot)
    assert replay_after_cancel.data["draft_position"]["matches_request"] is False
    assert replay_after_cancel.data["draft_position"]["siblings"] == ["22", "25"]


def test_noop_replay_reflects_later_change_in_draft(scope):
    context, snapshot = scope
    args = move(target="22", placement="first")
    first = stage_block_move(args, context, snapshot)
    later = stage_block_move(
        move(target="25", placement="first"),
        replace(context, tool_call_id="later", draft=first.draft),
        snapshot,
    )
    replay = stage_block_move(args, replace(context, draft=later.draft), snapshot)
    assert replay.data["stored_position"]["matches_request"] is True
    assert replay.data["draft_position"]["matches_request"] is False
    assert "다릅니다" in replay.data["position_note"]
    assert replay.data["draft_position"]["siblings"] == ["25", "22"]


def test_replay_reports_target_deleted_in_draft(scope):
    context, snapshot = scope
    args = move(target="22", placement="first")
    first = stage_block_move(args, context, snapshot)
    draft = first.draft.model_copy(
        update={
            "items": ({"item_id": "delete", "action": "delete", "target_id": "22"},),
            "version": first.draft.version + 1,
        }
    )
    replay = stage_block_move(args, replace(context, draft=draft), snapshot)
    assert replay.data["stored_position"]["matches_request"] is True
    assert replay.data["draft_position"] == {
        "target_present": False,
        "parent_id": None,
        "siblings": [],
        "matches_request": None,
    }
    assert "삭제 예정" in replay.data["position_note"]


def test_replay_reports_deleted_after_reference(scope):
    context, snapshot = scope
    args = move(target="25", placement="after", after="22")
    first = stage_block_move(args, context, snapshot)
    draft = first.draft.model_copy(
        update={
            "items": ({"item_id": "delete", "action": "delete", "target_id": "22"},),
            "version": first.draft.version + 1,
        }
    )
    replay = stage_block_move(args, replace(context, draft=draft), snapshot)
    assert replay.data["stored_position"]["matches_request"] is True
    assert replay.data["draft_position"]["target_present"] is True
    assert replay.data["draft_position"]["matches_request"] is False


def test_pending_move_to_different_parent_reports_both_parent_ids(scope):
    context, snapshot = scope
    args = move(target="22", parent="26")
    first = stage_block_move(args, context, snapshot)
    second_context = replace(context, tool_call_id="next", draft=first.draft)
    second = stage_block_move(args, second_context, snapshot)
    assert second.data["status"] == "already_staged"
    assert second.data["stored_position"]["parent_id"] == "21"
    assert second.data["stored_position"]["matches_request"] is False
    assert second.data["draft_position"]["parent_id"] == "26"
    assert second.data["draft_position"]["matches_request"] is True


def test_same_order_in_different_parent_still_stages_move(scope):
    context, snapshot = scope
    # 이동 전후 형제 목록이 같아도 부모가 바뀌면 실제 이동이다.
    blocks = tuple(block for block in snapshot.blocks if block.block_id != "25")
    result = stage_block_move(move(parent="26"), context, replace(snapshot, blocks=blocks))
    assert result.data["before_siblings"] == result.data["after_siblings"] == ["22"]
    assert result.data["status"] == "staged" and len(result.draft.items) == 1


def test_move_between_parents_preserves_subtree(scope):
    context, snapshot = scope
    result = stage_block_move(move(parent="26"), context, snapshot)
    assert result.data["before_parent_id"] == "21"
    assert result.data["after_parent_id"] == "26"
    assert result.data["after_siblings"] == ["22"]
    assert result.draft.items[0]["target_id"] == "22"


@pytest.mark.parametrize(
    "args,code",
    [
        (move("20", "26"), "activity_move_forbidden"),
        (move("21", "20"), "protected_category"),
        (move("22", "22"), "move_into_self"),
        (move("22", "23"), "move_into_self"),
        (move("22", "25"), "max_depth_exceeded"),
        (move("22", "23", "after", "24"), "move_into_self"),
        (move("22", "26", "after", "25"), "invalid_placement"),
        (move("22", "21", "after", "22"), "invalid_placement"),
        (move("22", "99"), "unknown_block"),
    ],
)
def test_invalid_moves_are_rejected(scope, args, code):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(args, context, snapshot)
    assert error.value.code == code
    assert context.draft == DraftState()


def test_move_does_not_cross_activity_or_use_stale_snapshot(scope):
    context, snapshot = scope
    wrong = replace(snapshot, activity=snapshot.activity.model_copy(update={"map_version": 8}))
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(move(), context, wrong)
    assert error.value.code == "version_conflict"
    wrong = replace(snapshot, activity=snapshot.activity.model_copy(update={"user_id": "99"}))
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(move(), context, wrong)
    assert error.value.code == "activity_scope_mismatch"


def test_move_needs_matching_explicit_request(scope):
    context, snapshot = scope
    bad = move().model_copy(
        update={
            "explicit_request": move().explicit_request.model_copy(update={"quote": "다른 요청"})
        }
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(bad, context, snapshot)
    assert error.value.code == "invalid_request_evidence"
    message = "결제 오류 개선을 옮기지 말아줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = move().model_copy(
        update={"explicit_request": move().explicit_request.model_copy(update={"quote": message})}
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(args, context, snapshot)
    assert error.value.code == "request_intent_unclear"


def test_ambiguous_ordinal_position_requires_clarification(scope):
    context, snapshot = scope
    message = "결제 오류 개선을 세 번째 블록으로 옮겨줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = move().model_copy(
        update={"explicit_request": move().explicit_request.model_copy(update={"quote": message})}
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(args, context, snapshot)
    assert error.value.code == "request_intent_unclear"


def test_replay_and_changed_input(scope):
    context, snapshot = scope
    first = stage_block_move(move(), context, snapshot)
    replay = stage_block_move(move(), replace(context, draft=first.draft), snapshot)
    assert replay.data["status"] == "already_processed" and replay.data["item_unchanged"] is True
    assert replay.draft is None
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(move(parent="26"), replace(context, draft=first.draft), snapshot)
    assert error.value.code == "duplicate_call_conflict"
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(
            move(parent="26"), replace(context, tool_call_id="other", draft=first.draft), snapshot
        )
    assert error.value.code == "already_moved"


def test_existing_operations_are_applied_in_order(scope):
    context, snapshot = scope
    existing = (
        {"item_id": "other", "action": "update", "target_id": "25", "content": "변경"},
        {
            "item_id": "add",
            "action": "add",
            "parent_id": "21",
            "content": "새 항목",
            "placement": "first",
        },
        {
            "item_id": "move-other",
            "action": "move",
            "target_id": "25",
            "parent_id": "26",
            "placement": "last",
        },
    )
    draft = DraftState(version=2, items=existing)
    result = stage_block_move(
        move(parent="26", placement="after", after="25"), replace(context, draft=draft), snapshot
    )
    assert result.draft.items[:3] == existing
    assert result.data["before_siblings"] == ["temporary:add", "22"]
    assert result.data["after_siblings"] == ["25", "22"]


def test_pending_delete_cannot_be_used_as_target_parent_or_after(scope):
    context, snapshot = scope
    delete = {"item_id": "delete", "action": "delete", "target_id": "25"}
    context = replace(context, draft=DraftState(version=1, items=(delete,)))
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(move("25"), context, snapshot)
    assert error.value.code == "target_pending_delete"
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(move(placement="after", after="25"), context, snapshot)
    assert error.value.code == "invalid_placement"


def test_new_subtree_depth_counts_draft_additions(scope):
    context, snapshot = scope
    # 4단계 항목 아래 새 5단계 블록이 있으면 5단계로 옮길 수 없다.
    add = {"item_id": "add", "action": "add", "parent_id": "25", "content": "새 내용"}
    context = replace(context, draft=DraftState(version=1, items=(add,)))
    with pytest.raises(ToolDispatchError) as error:
        stage_block_move(move("25", "22"), context, snapshot)
    assert error.value.code == "max_depth_exceeded"


@pytest.mark.parametrize("rejected", [False, True])
@pytest.mark.asyncio
async def test_move_uses_shared_commit_and_waits_for_result(open_saver, repo, user_id, rejected):
    text = "결제 오류 개선을 다른 사례 뒤로 옮겨줘"
    turn = await new_turn(repo, user_id, text)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "move",
                    "name": "block_edit",
                    "args": {
                        "action": "move",
                        "target_id": "202",
                        "parent_id": "201",
                        "placement": "after",
                        "after_id": "204",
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
                row("204", "201", 4, content="다른 사례", position=1),
            ),
        )
        return stage_block_move(args, context, snapshot)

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
                        "action": "move",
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
            model=ScriptedModel([choose, AIMessage(content="이동 변경안을 준비했어요.")]),
            tools=ToolRegistry({"block_edit": handler}),
            committer=committer,
        ).run(turn)
    assert len(committer.sent) == 1
    item = committer.sent[0]["items"][0]
    assert (item.action, item.target_id, item.parent_id, item.placement, item.after_id) == (
        "move",
        "202",
        "201",
        "after",
        "204",
    )
    assert item.explicit_request.quote == text
    if rejected:
        assert result.status == "failed" and result.code == "commit_rejected"
        assert result.request.committed_version is None
    else:
        assert result.status == "completed" and result.request.committed_version == 43


@pytest.mark.asyncio
async def test_noop_move_does_not_call_shared_commit(open_saver, repo, user_id):
    text = "결제 오류 개선을 맨 앞으로 옮겨줘"
    turn = await new_turn(repo, user_id, text)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "move",
                    "name": "block_edit",
                    "args": {
                        "action": "move",
                        "target_id": "202",
                        "parent_id": "201",
                        "placement": "first",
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
                row("204", "201", 4, content="다른 사례", position=1),
            ),
        )
        return stage_block_move(args, context, snapshot)

    class Committer:
        async def commit(self, **kwargs):
            raise AssertionError("같은 위치는 저장하지 않습니다")

    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([choose, AIMessage(content="이미 맨 앞에 있어요.")]),
            tools=ToolRegistry({"block_edit": handler}),
            committer=Committer(),
        ).run(turn)
    assert result.status == "completed"
    assert result.request.committed_version is None
    assert result.message.ai_responses == ["이미 맨 앞에 있어요."]
