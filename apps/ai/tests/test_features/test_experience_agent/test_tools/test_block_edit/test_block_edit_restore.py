"""프로그램 설명: 삭제한 문장을 원문 그대로 되살리는 변경안과 지울 문장 확인 검증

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

from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.handler import build_block_edit
from features.experience_agent.tools.contracts import ToolDispatchError
from features.experience_agent.tools.map_change_lookup.changes import DeletedText
from tests.test_features.test_experience_agent.fake_intent import FakeIntent, asked
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    row,
)
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    scope as edit_scope,
)

TEXT = "아까 삭제한거 돌려줘"


async def restore(*deleted, target_id="90", text=TEXT, kind="restore"):
    context, snapshot = edit_scope.__wrapped__()
    context = replace(context, request=context.request.model_copy(update={"user_message": text}))

    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    async def deleted_reader(user_id, activity_id):
        assert (user_id, activity_id) == ("10", "20")
        return list(deleted)

    registry = ToolRegistry(
        {"block_edit": build_block_edit(Reader(), deleted_reader, intent=FakeIntent(asked(kind)))}
    )
    return await registry.execute(
        "block_edit",
        {
            "action": "restore",
            "target_id": target_id,
            "explicit_request": {"message_id": "30", "quote": text},
        },
        context,
    )


@pytest.mark.asyncio
async def test_restores_saved_text_to_its_place():
    # 활동 이름이 바뀐 뒤에도 카테고리 위치로 찾는다.
    path = "옛 이름 > 문제해결 > 결제 오류 개선 > 교훈: 로그부터 확인"
    result = await restore(DeletedText("90", path, False, False))
    item = result.draft.items[0]
    assert (item["action"], item["parent_id"], item["content"]) == (
        "add",
        "22",
        "교훈: 로그부터 확인",
    )
    assert result.data["parent"] == "결제 오류 개선"


@pytest.mark.asyncio
async def test_missing_children_are_reported_or_left_to_the_button():
    path = "인턴 > 문제해결 > 배포 자동화"
    result = await restore(DeletedText("90", path, False, True))
    assert "하위 내용" in result.data["note"]
    with pytest.raises(ToolDispatchError) as error:
        await restore(DeletedText("90", path, True, True))
    assert error.value.code == "use_revert_button"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("block_id", "path", "code"),
    [
        ("91", "인턴 > 문제해결 > 배포 자동화", "deleted_block_not_found"),
        ("90", "인턴 > 없는 카테고리 > 배포 자동화", "restore_place_missing"),
        ("90", "인턴 > 문제해결 > 다른 사례", "already_restored"),
    ],
)
async def test_unsafe_restore_is_refused(block_id, path, code):
    with pytest.raises(ToolDispatchError) as error:
        await restore(DeletedText(block_id, path, False, False))
    assert error.value.code == code


@pytest.mark.asyncio
async def test_other_requests_never_restore():
    # 삭제가 저장되지 않아 다시 말했을 때 예전 삭제 문장을 되살린 적이 있다.
    with pytest.raises(ToolDispatchError) as error:
        await restore(
            DeletedText("90", "인턴 > 문제해결 > 배포 자동화", False, False),
            text="배포 자동화 문장 삭제해줘",
            kind="delete",
        )
    assert error.value.code == "restore_not_requested"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("text", "target_id", "wrong"),
    [
        ("회의 내용을 표로 공유한 경험 문장 삭제해줘", "30", True),
        ("회의 내용을 표로 공유한 경험 문장 삭제해줘", "31", False),
        ("회의 내용을 표로 공유 문장 삭제해줘", "30", False),
        ("회의 문장 삭제해줘", "30", False),
        # 긴 문장과 대상을 함께 말했으면 대상을 직접 가리킨 것이다.
        ("회의 내용을 표로 공유한 경험 말고 회의 내용을 표로 공유 이거 삭제해줘", "30", False),
    ],
)
async def test_similar_sentence_is_not_deleted_instead(text, target_id, wrong):
    context, snapshot = edit_scope.__wrapped__()
    context = replace(context, request=context.request.model_copy(update={"user_message": text}))
    snapshot = replace(
        snapshot,
        blocks=(
            *snapshot.blocks,
            row("30", "21", 4, content="회의 내용을 표로 공유", position=2),
            row("31", "21", 4, content="회의 내용을 표로 공유한 경험", position=3),
        ),
    )

    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    registry = ToolRegistry(
        {"block_edit": build_block_edit(Reader(), intent=FakeIntent(asked("delete", target_id)))}
    )
    call = {
        "action": "delete",
        "target_id": target_id,
        "explicit_request": {"message_id": "30", "quote": text},
    }
    if wrong:
        with pytest.raises(ToolDispatchError) as error:
            await registry.execute("block_edit", call, context)
        assert error.value.code == "wrong_target" and "31" in str(error.value)
    else:
        result = await registry.execute("block_edit", call, context)
        assert result.draft.items[0]["target_id"] == target_id
