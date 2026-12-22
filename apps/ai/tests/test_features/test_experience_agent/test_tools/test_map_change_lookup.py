"""프로그램 설명: 소유 범위 저장 이력·결과 조회 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 실제 원장 형식·소유권·활동 범위·페이지·입력 한도 검증 [FO-254] |
| 2026.12.22 | 최진혁 | id 타입이 틀린 이력 cursor 안전 처리 검증 [FO-254] |
"""

import base64
import json
from dataclasses import replace
from uuid import uuid4

import pytest
import pytest_asyncio

from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError
from features.experience_agent.tools.map_change_lookup.handler import build_map_change_lookup
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    scope as edit_scope,
)


@pytest_asyncio.fixture
async def ledger(clean_db):
    async with clean_db.acquire() as conn:
        # 테스트 전용 임시 테이블로 메인 서버 원장의 읽기 계약만 재현한다.
        await conn.execute("""CREATE TEMP TABLE ai_commit_request (
            user_id bigint NOT NULL, request_id uuid NOT NULL, block_id bigint,
            result jsonb NOT NULL, created_at timestamptz NOT NULL,
            PRIMARY KEY (user_id,request_id)) ON COMMIT PRESERVE ROWS""")
        yield conn


def result(request_id, activity="20", count=3):
    return {
        "request_id": str(request_id),
        "activity_id": activity,
        "previous_version": 4,
        "map_version": 5,
        "previous_activity_version": 2,
        "activity_version": 3,
        "applied": [
            {"item_id": f"i{i}", "block_id": str(100 + i), "path": "인턴 > 사례", "action": "add"}
            for i in range(count)
        ],
    }


async def insert(conn, user, request_id, activity="20", hour=0):
    await conn.execute(
        "INSERT INTO ai_commit_request VALUES($1,$2,$3,$4::jsonb,'2026-12-22 00:00:00+00'::timestamptz + $5 * interval '1 hour')",
        user,
        request_id,
        int(activity),
        json.dumps(result(request_id, activity)),
        hour,
    )


@pytest.mark.asyncio
async def test_history_is_scoped_and_keyset_paged(ledger):
    context, _ = edit_scope.__wrapped__()
    ids = [uuid4() for _ in range(3)]
    for i, request_id in enumerate(ids):
        await insert(ledger, int(context.request.user_id), request_id, hour=i)
    await insert(ledger, int(context.request.user_id), uuid4(), activity="21", hour=4)
    await insert(ledger, 99, uuid4(), activity="20", hour=5)
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    first = await registry.execute("map_change_lookup", {"action": "history", "limit": 2}, context)
    assert [item["request_id"] for item in first.data["items"]] == [str(ids[2]), str(ids[1])]
    assert first.data["has_more"] is True and first.data["next_cursor"]
    second = await registry.execute(
        "map_change_lookup",
        {"action": "history", "limit": 2, "cursor": first.data["next_cursor"]},
        context,
    )
    assert [item["request_id"] for item in second.data["items"]] == [str(ids[0])]
    assert second.data["has_more"] is False and second.data["next_cursor"] is None
    assert "현재 맵 상태" in first.data["notice"]
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup",
            {"action": "history", "activity_id": "21", "cursor": first.data["next_cursor"]},
            context,
        )
    assert error.value.code == "invalid_cursor"


@pytest.mark.asyncio
async def test_result_checks_owner_and_pages_real_commit_items(ledger):
    context, _ = edit_scope.__wrapped__()
    request_id = uuid4()
    await insert(ledger, int(context.request.user_id), request_id)
    # 다른 사용자가 같은 request_id를 가져도 소유자의 결과만 보인다.
    await insert(ledger, 99, request_id, activity="21")
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    first = await registry.execute(
        "map_change_lookup",
        {"action": "read_result", "request_id": str(request_id), "limit": 2},
        context,
    )
    assert first.data["activity_id"] == "20" and [x["item_id"] for x in first.data["applied"]] == [
        "i0",
        "i1",
    ]
    assert first.data["has_more"] is True and "can_revert" not in first.data
    second = await registry.execute(
        "map_change_lookup",
        {
            "action": "read_result",
            "request_id": str(request_id),
            "cursor": first.data["next_cursor"],
        },
        context,
    )
    assert [x["item_id"] for x in second.data["applied"]] == ["i2"] and not second.data["has_more"]
    other_user = replace(
        context,
        request=context.request.model_copy(update={"user_id": "98"}),
        activity=context.activity.model_copy(update={"user_id": "98"}),
    )
    missing = await registry.execute(
        "map_change_lookup", {"action": "read_result", "request_id": str(request_id)}, other_user
    )
    assert missing.data["status"] == "not_found" and "단정" in missing.data["notice"]
    different = await registry.execute(
        "map_change_lookup",
        {"action": "read_result", "activity_id": "21", "request_id": str(request_id)},
        context,
    )
    assert different.data["status"] == "not_found"
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup",
            {
                "action": "read_result",
                "request_id": str(uuid4()),
                "cursor": first.data["next_cursor"],
            },
            context,
        )
    assert error.value.code == "invalid_cursor"


@pytest.mark.asyncio
async def test_result_and_history_shrink_to_input_budget(ledger):
    context, _ = edit_scope.__wrapped__()
    request_id = uuid4()
    for i in range(3):
        await insert(
            ledger, int(context.request.user_id), request_id if i == 0 else uuid4(), hour=i
        )
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})

    def fits(result, reserve):
        return len(result.data.get("items", result.data.get("applied", []))) <= 1

    context = replace(context, fits=fits)
    history = await registry.execute("map_change_lookup", {"action": "history"}, context)
    assert (
        len(history.data["items"]) == 1 and history.data["has_more"] and history.data["next_cursor"]
    )
    item = await registry.execute(
        "map_change_lookup", {"action": "read_result", "request_id": str(request_id)}, context
    )
    assert len(item.data["applied"]) == 1 and item.data["has_more"] and item.data["next_cursor"]
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup",
            {"action": "history"},
            replace(context, fits=lambda result, reserve: False),
        )
    assert error.value.code == "context_full"


@pytest.mark.asyncio
async def test_invalid_cursor_and_malformed_result_fail_safely(ledger):
    context, _ = edit_scope.__wrapped__()
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup", {"action": "history", "cursor": "not-base64"}, context
        )
    assert error.value.code == "invalid_cursor"
    # 범위는 맞지만 id가 문자열이 아닌 cursor도 실행 중단이 아니라 invalid_cursor다.
    forged = base64.b64encode(
        json.dumps(
            {
                "action": "history",
                "user": context.request.user_id,
                "activity": context.request.activity_id,
                "request": None,
                "at": "2026-12-22T00:00:00+00:00",
                "id": 1,
            }
        ).encode(),
        altchars=b"-_",
    ).decode()
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup", {"action": "history", "cursor": forged}, context
        )
    assert error.value.code == "invalid_cursor"
    request_id = uuid4()
    await ledger.execute(
        "INSERT INTO ai_commit_request VALUES($1,$2,20,$3::jsonb,now())",
        int(context.request.user_id),
        request_id,
        json.dumps({"request_id": str(request_id)}),
    )
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup", {"action": "read_result", "request_id": str(request_id)}, context
        )
    assert error.value.code == "invalid_result"
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "map_change_lookup", {"action": "history", "request_id": str(request_id)}, context
        )
    assert error.value.code == "invalid_tool_input"
    mismatch = replace(context, activity=context.activity.model_copy(update={"user_id": "99"}))
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute("map_change_lookup", {"action": "history"}, mismatch)
    assert error.value.code == "activity_scope_mismatch"


@pytest.mark.asyncio
async def test_legacy_result_does_not_invent_activity_or_revert_state(ledger):
    context, _ = edit_scope.__wrapped__()
    request_id = uuid4()
    old = {"request_id": str(request_id), "previous_version": 4, "map_version": 5, "applied": []}
    await ledger.execute(
        "INSERT INTO ai_commit_request VALUES($1,$2,NULL,$3::jsonb,now())",
        int(context.request.user_id),
        request_id,
        json.dumps(old),
    )
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    data = (
        await registry.execute(
            "map_change_lookup", {"action": "read_result", "request_id": str(request_id)}, context
        )
    ).data
    assert data["status"] == "ok" and data["activity_id"] is None
    assert data["previous_activity_version"] is None and data["activity_version"] is None
    assert "can_revert" not in data and "현재 맵 상태" in data["notice"]
    history = (await registry.execute("map_change_lookup", {"action": "history"}, context)).data
    assert history["items"] == [] and "빠질 수" in history["notice"]
