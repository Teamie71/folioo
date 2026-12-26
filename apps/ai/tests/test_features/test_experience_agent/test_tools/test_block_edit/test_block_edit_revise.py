"""프로그램 설명: 저장 전 변경안 보정(revise_draft)의 제외·교체·의존성 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 요청 확인 대역 연결 [FO-256] |
"""

from dataclasses import replace
from uuid import NAMESPACE_URL, uuid5

import pytest
from langchain_core.messages import AIMessage
from pydantic import ValidationError

from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import CommitRequest
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.handler import build_block_edit
from features.experience_agent.tools.block_edit.stage_revise import stage_draft_revise
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import ToolDispatchError
from tests.test_features.test_experience_agent.fake_intent import FakeIntent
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

    registry = ToolRegistry({"block_edit": build_block_edit(Reader(), intent=FakeIntent())})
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


def test_omitted_placement_keeps_after_id(scope):
    context, snapshot = scope
    context = with_message(context, "새 카테고리를 결제 오류 사례 뒤로 옮겨줘")
    result = stage_draft_revise(
        revise(replace_item_ids=["c1"], replacement_items=[{"placement": None, "after_id": "26"}]),
        context,
        snapshot,
    )
    item = result.draft.items[1]
    assert "placement" not in item and item["after_id"] == "26"


@pytest.mark.asyncio
async def test_edit_then_replace_commits_through_runtime(open_saver, repo, user_id):
    """block_edit로 만든 작업을 같은 요청에서 고쳐도 호출 기록 검사에 막히지 않고 저장된다."""
    text = "결제 오류 개선을 결제 실패율 개선으로 고쳐줘. 아니 결제 실패율 30% 개선으로 고쳐줘 30%"
    turn = await new_turn(repo, user_id, text)
    edit_id = "be_" + uuid5(NAMESPACE_URL, f"{turn.request_id}:edit").hex

    async def reader_snapshot(user, activity_id):
        activity = MemoryMapReader(user_id).activity
        return CurrentActivitySnapshot(
            activity,
            (
                row("200", "1", 2, "EXPERIENCE", activity.name),
                row("201", "200", 3, "SECTION_PROBLEM_SOLVING"),
                row("202", "201", 4, content="결제 오류 개선"),
            ),
        )

    class Reader:
        get_activity_snapshot = staticmethod(reader_snapshot)

    edit = AIMessage(
        content="",
        tool_calls=[
            {
                "id": "edit",
                "name": "block_edit",
                "args": {"action": "update", "target_id": "202", "content": "결제 실패율 개선"},
            }
        ],
    )
    fix = AIMessage(
        content="",
        tool_calls=[
            {
                "id": "fix",
                "name": "block_edit",
                "args": {
                    "action": "revise_draft",
                    "expected_draft_version": 1,
                    "reason": "사용자가 문장 정정",
                    "replace_item_ids": [edit_id],
                    "replacement_items": [{"content": "결제 실패율 30% 개선"}],
                },
            }
        ],
    )

    class Committer:
        sent = []

        async def commit(self, **kwargs):
            self.sent.append(kwargs)
            from features.experience_agent.integrations.contracts import CommitResult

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
                    {"item_id": edit_id, "block_id": "202", "path": "인턴", "action": "update"}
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
            model=ScriptedModel([edit, fix, AIMessage(content="고쳤어요.")]),
            tools=ToolRegistry({"block_edit": build_block_edit(Reader(), intent=FakeIntent())}),
            committer=committer,
        ).run(turn)
    assert result.status == "completed", result.code
    (item,) = committer.sent[0]["items"]
    assert item.item_id == edit_id and item.content == "결제 실패율 30% 개선"
