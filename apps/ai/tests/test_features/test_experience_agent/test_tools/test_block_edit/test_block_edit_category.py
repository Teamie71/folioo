"""프로그램 설명: 카테고리 생성 변경안·임시 참조 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 요청 낱말 검사는 test_request_check로 옮김 [FO-256] |
"""

import hashlib
import json
from dataclasses import replace
from types import SimpleNamespace

import pytest
from langchain_core.messages import AIMessage
from pydantic import ValidationError

from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState, EditCallReceipt
from features.experience_agent.integrations.backend import BackendCommitError
from features.experience_agent.integrations.contracts import CommitRequest, CommitResult
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.stage_category import stage_category_create
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import validate_edit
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
    message = "이 활동에 협업 경험 카테고리를 만들어줘"
    return replace(
        context, request=context.request.model_copy(update={"user_message": message})
    ), snapshot


def create(**changes):
    return BlockEditInput.model_validate(
        {
            "action": "create_category",
            "parent_id": "20",
            "content": "협업 경험",
            "explicit_request": {
                "message_id": "30",
                "quote": "이 활동에 협업 경험 카테고리를 만들어줘",
            },
            **changes,
        }
    )


@pytest.mark.parametrize(
    "placement,after,position", [("first", None, 1), ("last", None, 3), ("after", "21", 2)]
)
def test_user_category_placement_and_temporary_reference(scope, placement, after, position):
    context, snapshot = scope
    result = stage_category_create(create(placement=placement, after_id=after), context, snapshot)
    assert result.data["status"] == "staged"
    assert (
        result.data["name"],
        result.data["kind"],
        result.data["level"],
        result.data["position"],
    ) == ("협업 경험", "CONTENT", 3, position)
    assert result.data["temporary_reference"] == {"parent_item_id": result.data["item_id"]}
    (item,) = result.draft.items
    assert item["action"] == "add" and item["parent_id"] == "20"
    assert item["content"] == "협업 경험" and "section_kind" not in item
    assert item["explicit_request"]["quote"] == context.request.user_message
    assert context.draft == DraftState() and len(result.draft.edit_call_receipts) == 1

    child = {
        "item_id": "child",
        "action": "add",
        "parent_item_id": item["item_id"],
        "content": "팀 협업 내용",
    }
    request = CommitRequest(
        user_id="10",
        request_id=context.request.request_id,
        activity_id="20",
        base_map_version=5,
        base_activity_version=3,
        items=[item, child],
    )
    assert request.items[1].parent_item_id == request.items[0].item_id


def test_default_category_uses_section_kind_and_rejects_duplicate(scope):
    context, snapshot = scope
    message = "담당업무 기본 카테고리를 만들어줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = create(
        content=None, section_kind="TASK", explicit_request={"message_id": "30", "quote": message}
    )
    result = stage_category_create(args, context, snapshot)
    assert (result.data["name"], result.data["kind"]) == ("담당업무", "SECTION_TASK")
    assert result.draft.items[0]["section_kind"] == "TASK"
    assert "content" not in result.draft.items[0]
    duplicate_message = "문제해결 기본 카테고리를 만들어줘"
    duplicate_context = replace(
        context, request=context.request.model_copy(update={"user_message": duplicate_message})
    )
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(
            create(
                content=None,
                section_kind="PROBLEM_SOLVING",
                explicit_request={"message_id": "30", "quote": duplicate_message},
            ),
            duplicate_context,
            snapshot,
        )
    assert error.value.code == "duplicate_category"
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(
            args, replace(context, tool_call_id="another", draft=result.draft), snapshot
        )
    assert error.value.code == "duplicate_category"


def test_same_user_category_name_is_not_treated_as_default_duplicate(scope):
    context, snapshot = scope
    # 메인 서버는 사용자 카테고리의 이름 중복을 금지하지 않는다.
    result = stage_category_create(create(), context, snapshot)
    assert result.data["status"] == "staged"


def test_position_accounts_for_existing_draft_and_rejects_removed_anchor(scope):
    context, snapshot = scope
    addition = {
        "item_id": "old",
        "action": "add",
        "parent_id": "20",
        "content": "기존 계획",
        "placement": "first",
    }
    draft = DraftState(version=1, items=(addition,))
    result = stage_category_create(
        create(placement="after", after_id="21"), replace(context, draft=draft), snapshot
    )
    assert result.data["position"] == 3 and result.draft.items[0] == addition
    moved = {
        "item_id": "move",
        "action": "move",
        "target_id": "26",
        "parent_id": "21",
        "placement": "last",
    }
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(
            create(placement="after", after_id="26"),
            replace(context, draft=DraftState(items=(moved,))),
            snapshot,
        )
    assert error.value.code == "invalid_placement"


def test_activity_scope_version_and_proof_are_checked(scope):
    context, snapshot = scope
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(create(parent_id="21"), context, snapshot)
    assert error.value.code == "activity_scope_mismatch"
    stale = replace(snapshot, activity=snapshot.activity.model_copy(update={"map_version": 6}))
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(create(), context, stale)
    assert error.value.code == "version_conflict"
    bad = create(explicit_request={"message_id": "30", "quote": "다른 발언"})
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(bad, context, snapshot)
    assert error.value.code == "invalid_request_evidence"


def test_invalid_names_and_default_type_are_rejected():
    for values in (
        {"content": "  "},
        {"content": "😀" * 251},
        {"content": None},
        {"content": "이름", "section_kind": "TASK"},
        {"content": None, "section_kind": "INVALID"},
        {"explicit_request": None},
    ):
        with pytest.raises(ValidationError):
            create(**values)
    assert create(content="😀" * 250).content == "😀" * 250


def test_duplicate_call_and_removed_item_are_reported(scope):
    context, snapshot = scope
    args = create()
    first = stage_category_create(args, context, snapshot)
    replay = stage_category_create(args, replace(context, draft=first.draft), snapshot)
    assert replay.data["status"] == "already_processed" and replay.data["item_present"] is True
    assert replay.data["item_unchanged"] is True and replay.draft is None
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(
            create(content="다른 이름"), replace(context, draft=first.draft), snapshot
        )
    assert error.value.code == "duplicate_call_conflict"
    removed = first.draft.model_copy(update={"items": (), "version": first.draft.version + 1})
    replay = stage_category_create(args, replace(context, draft=removed), snapshot)
    assert replay.data["item_present"] is False and replay.data["item_unchanged"] is False


def test_new_optional_section_kind_preserves_legacy_move_call_fingerprint(scope):
    context, snapshot = scope
    message = "결제 오류 개선을 맨 앞으로 옮겨줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = BlockEditInput(
        action="move",
        target_id="22",
        parent_id="21",
        placement="first",
        explicit_request={"message_id": "30", "quote": message},
    )
    old_payload = args.model_dump(mode="json")
    old_payload.pop("section_kind")
    old_payload.pop("old_text")
    old_fingerprint = hashlib.sha256(
        json.dumps(old_payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode(
            "utf-8"
        )
    ).hexdigest()
    checked = validate_edit(args, context, snapshot)
    assert checked.fingerprint == old_fingerprint
    receipt = EditCallReceipt(item_id=checked.item_id, fingerprint=old_fingerprint)
    replay = validate_edit(
        args, replace(context, draft=DraftState(edit_call_receipts=(receipt,))), snapshot
    )
    assert replay.replayed is True


@pytest.mark.parametrize("rejected", [False, True])
@pytest.mark.asyncio
async def test_category_shared_commit_waits_for_server_result(open_saver, repo, user_id, rejected):
    text = "협업 경험 카테고리를 만들어줘"
    turn = await new_turn(repo, user_id, text)

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "create",
                    "name": "block_edit",
                    "args": {
                        "action": "create_category",
                        "parent_id": "200",
                        "content": "협업 경험",
                        "placement": "last",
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
            ),
        )
        return stage_category_create(args, context, snapshot)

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
                        "block_id": "205",
                        "path": "인턴",
                        "action": "add",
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
            model=ScriptedModel([choose, AIMessage(content="카테고리를 준비했어요.")]),
            tools=ToolRegistry({"block_edit": handler}),
            committer=committer,
        ).run(turn)
    assert len(committer.sent) == 1
    (item,) = committer.sent[0]["items"]
    assert (item.action, item.parent_id, item.content, item.placement) == (
        "add",
        "200",
        "협업 경험",
        "last",
    )
    assert item.explicit_request.quote == text
    if rejected:
        assert result.status == "failed" and result.code == "commit_rejected"
        assert result.request.committed_version is None
        assert result.message.ai_responses != ["카테고리를 준비했어요."]
    else:
        assert result.status == "completed" and result.request.committed_version == 43


def test_category_description_is_refused_and_exact_name_is_accepted(scope):
    context, snapshot = scope
    message = "‘수상·장학’  카테고리 만들고 성적 우수 장학금 5회 받은 거 정리해줘"
    ctx = replace(context, request=context.request.model_copy(update={"user_message": message}))
    request = {"message_id": str(ctx.request.message_id), "quote": message}
    with pytest.raises(ToolDispatchError) as error:
        stage_category_create(
            create(
                content="수상·장학 관련 경험을 정리하는 카테고리입니다.", explicit_request=request
            ),
            ctx,
            snapshot,
        )
    assert error.value.code == "category_name_mismatch"
    result = stage_category_create(
        create(content="수상·장학", explicit_request=request), ctx, snapshot
    )
    assert result.draft.items[0]["content"] == "수상·장학"


def test_name_decided_in_recent_talk_is_accepted(scope):
    context, snapshot = scope
    message = "응, 아까 말한 경험 카테고리 만들어줘"
    turn = SimpleNamespace(
        message=SimpleNamespace(user_message="이름은 협업 경험으로 하자", ai_responses=["좋아요."])
    )
    ctx = replace(
        context,
        request=context.request.model_copy(update={"user_message": message}),
        recent_turns=(turn,),
    )
    request = {"message_id": str(ctx.request.message_id), "quote": message}
    result = stage_category_create(
        create(content="협업 경험", explicit_request=request), ctx, snapshot
    )
    assert result.data["status"] == "staged"
