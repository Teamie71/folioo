"""프로그램 설명: 등록되는 블록 편집 핸들러의 현재 활동 범위·분기 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 요청 확인 대역 연결 [FO-256] |
"""

from dataclasses import replace

import pytest

from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.handler import build_block_edit
from features.experience_agent.tools.contracts import ToolDispatchError
from tests.test_features.test_experience_agent.fake_intent import FakeIntent, asked
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    scope as delete_scope,
)


@pytest.fixture
def scope():
    return delete_scope.__wrapped__()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "action,target,parent,content,message",
    [
        ("rename_activity", "20", None, "결제 개선", "활동 이름을 결제 개선으로 바꿔줘"),
        ("update", "22", None, "결제 성공률 개선", "결제 오류 개선을 결제 성공률 개선으로 고쳐줘"),
        ("delete", "22", None, None, "결제 오류 개선을 삭제해줘"),
        ("move", "22", "26", None, "결제 오류 개선을 협업 경험 아래로 옮겨줘"),
        ("create_category", None, "20", "새 카테고리", "새 카테고리를 만들어줘"),
    ],
)
async def test_registered_handler_dispatches_with_server_owned_snapshot(
    scope, action, target, parent, content, message
):
    context, snapshot = scope
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    calls = []

    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            calls.append((user_id, activity_id))
            return snapshot

    intent = FakeIntent(
        asked(action, target or "", destination_ids=[parent or ""], new_name=content)
        if action != "update"
        else asked("edit_text", "22")
    )
    registry = ToolRegistry({"block_edit": build_block_edit(Reader(), intent=intent)})
    args = {"action": action, "target_id": target, "parent_id": parent, "content": content}
    if action != "update":
        args["explicit_request"] = {"message_id": "30", "quote": message}
    result = await registry.execute("block_edit", args, context)
    assert calls == [(context.request.user_id, context.request.activity_id)]
    assert result.data["status"] == "staged" and len(result.draft.items) == 1
    assert result.draft.items[0]["action"] == {
        "rename_activity": "update",
        "create_category": "add",
    }.get(action, action)


@pytest.mark.asyncio
async def test_handler_rejects_stale_or_missing_activity(scope):
    context, snapshot = scope

    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            return replace(
                snapshot, activity=snapshot.activity.model_copy(update={"activity_version": 4})
            )

    registry = ToolRegistry({"block_edit": build_block_edit(Reader(), intent=FakeIntent())})
    args = {
        "action": "delete",
        "target_id": "22",
        "explicit_request": {"message_id": "30", "quote": context.request.user_message},
    }
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute("block_edit", args, context)
    assert error.value.code == "version_conflict"

    class Missing:
        async def get_activity_snapshot(self, user_id, activity_id):
            raise SessionNotFoundError()

    with pytest.raises(ToolDispatchError) as error:
        await ToolRegistry(
            {"block_edit": build_block_edit(Missing(), intent=FakeIntent())}
        ).execute("block_edit", args, context)
    assert error.value.code == "activity_not_found"


def _registry(snapshot):
    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    intent = FakeIntent(asked("move", "22", destination_ids=["26"]))
    return ToolRegistry({"block_edit": build_block_edit(Reader(), intent=intent)})


@pytest.mark.asyncio
async def test_move_to_other_place_than_named_category_is_rejected(scope):
    context, snapshot = scope
    message = "결제 오류 개선을 협업 경험으로 옮겨줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    named = next(b for b in snapshot.blocks if b.level == 3 and b.content == "협업 경험")
    other = next(b for b in snapshot.blocks if b.level == 3 and b.block_id != named.block_id)
    args = {
        "action": "move",
        "target_id": "22",
        "parent_id": other.block_id,
        "explicit_request": {"message_id": "30", "quote": message},
    }
    with pytest.raises(ToolDispatchError, match=f"parent_id={named.block_id}") as error:
        await _registry(snapshot).execute("block_edit", args, context)
    assert error.value.code == "wrong_destination"
    result = await _registry(snapshot).execute(
        "block_edit", {**args, "parent_id": named.block_id}, context
    )
    assert result.data["status"] == "staged"


@pytest.mark.asyncio
async def test_guessed_block_id_error_tells_to_search(scope):
    context, snapshot = scope
    message = "결제 오류 개선을 삭제해줘"
    context = replace(context, request=context.request.model_copy(update={"user_message": message}))
    args = {
        "action": "delete",
        "target_id": "999",
        "explicit_request": {"message_id": "30", "quote": message},
    }
    with pytest.raises(ToolDispatchError, match="experience_lookup search"):
        await _registry(snapshot).execute("block_edit", args, context)
