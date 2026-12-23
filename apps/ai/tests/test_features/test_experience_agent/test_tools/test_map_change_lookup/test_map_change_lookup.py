"""프로그램 설명: 소유 범위 저장 이력·결과 조회 검증

작성자: 최진혁
최초 작성일: 2026.12.22
"""

import base64
import json
from dataclasses import replace
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
import pytest_asyncio

from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError
from features.experience_agent.tools.map_change_lookup.changes import (
    KST,
    ActivityPlace,
    DeletedText,
    DeletedTextReader,
    difference,
    read_changes,
    summarize,
)
from features.experience_agent.tools.map_change_lookup.handler import build_map_change_lookup
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    scope as edit_scope,
)

# 자정 무렵에 실행해도 저장 시각과 '오늘'이 어긋나지 않게 고정한다.
NOW = datetime(2026, 12, 22, 12, tzinfo=KST)


@pytest.fixture(autouse=True)
def fixed_today(monkeypatch):
    monkeypatch.setattr(
        "features.experience_agent.tools.map_change_lookup.handler.is_today",
        lambda when: when.astimezone(KST).date() == NOW.date(),
    )


def lookup_scope():
    """삭제 요청은 이력을 보지 않으므로 바뀐 내용을 묻는 말로 바꾼다."""
    context, snapshot = edit_scope.__wrapped__()
    request = context.request.model_copy(update={"user_message": "오늘 뭐 바뀌었어?"})
    return replace(context, request=request), snapshot


@pytest_asyncio.fixture
async def ledger(clean_db):
    async with clean_db.acquire() as conn:
        # 테스트 전용 임시 테이블로 메인 서버 원장의 읽기 계약만 재현한다.
        await conn.execute("""CREATE TEMP TABLE ai_commit_request (
            user_id bigint NOT NULL, request_id uuid NOT NULL, block_id bigint,
            result jsonb NOT NULL, created_at timestamptz NOT NULL,
            PRIMARY KEY (user_id,request_id)) ON COMMIT PRESERVE ROWS""")
        await conn.execute("""CREATE TEMP TABLE block (
            user_id bigint, id bigint, parent_id bigint, content text, placeholder text) ON COMMIT PRESERVE ROWS""")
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
    context, _ = lookup_scope()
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
    context, _ = lookup_scope()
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
    context, _ = lookup_scope()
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
    context, _ = lookup_scope()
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
    context, _ = lookup_scope()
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


def applied(block_id, path, action):
    return {"item_id": "i", "block_id": block_id, "path": path, "action": action}


async def save(conn, user, minute, *items):
    request_id = uuid4()
    await conn.execute(
        "INSERT INTO ai_commit_request VALUES($1,$2,20,$3::jsonb,$4)",
        user,
        request_id,
        json.dumps({**result(request_id), "applied": list(items)}),
        NOW + timedelta(seconds=minute),
    )


@pytest.mark.asyncio
async def test_history_tells_what_changed_and_sums_up_today(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    blank = "에피소드 한 줄 요약"
    await ledger.execute(
        "INSERT INTO block VALUES($1,20,1,'인턴십',NULL),($1,21,20,NULL,$2)", user, blank
    )
    await save(
        ledger,
        user,
        1,
        applied("30", "인턴 > 담당업무 > 결제 개선", "add"),
        applied("31", "인턴 > 담당업무 > 결제 개선 > 실패율 30% 감소", "add"),
        applied("32", f"인턴 > 문제해결 > {blank}", "add"),
        applied("33", f"인턴 > 문제해결 > {blank} > 재시도 구현", "add"),
        applied("34", "인턴 > 배운 점 > 회의 공유", "add"),
        applied("35", "인턴 > 담당업무 > 결제 개선 > 재시도 추가", "add"),
    )
    await save(
        ledger, user, 2, applied("31", "인턴 > 담당업무 > 결제 개선 > 실패율 35% 감소", "update")
    )
    await save(ledger, user, 3, applied("34", "인턴 > 배운 점 > 회의 공유", "delete"))
    await save(ledger, user, 4, applied("20", "인턴십", "update"))
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    data = (await registry.execute("map_change_lookup", {"action": "history"}, context)).data
    assert data["latest"] == ["활동 이름 수정: '인턴' → '인턴십'"]
    assert data["items"][1]["deleted_block_ids"] == ["34"]
    assert data["today"] == {
        "edited": [
            "활동 이름 수정: '인턴' → '인턴십'",
            "배운 점의 '회의 공유' 삭제",
            "담당업무의 내용 수정: '실패율 30% 감소' → '실패율 35% 감소'",
        ],
        # 빈칸 안내 문구는 경험 이름으로 말하지 않는다.
        "added": ["결제 개선"],
    }


@pytest.mark.asyncio
async def test_deleted_texts_are_read_in_owner_scope(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    await save(ledger, user, 1, applied("31", "인턴 > 담당업무 > 결제 > 감소", "add"))
    await save(ledger, user, 2, applied("30", "인턴 > 담당업무 > 결제", "delete"))
    await save(ledger, 99, 3, applied("40", "인턴 > 담당업무 > 남의 글", "delete"))
    found = await DeletedTextReader(ledger)(str(user), "20")
    assert found == [DeletedText("30", "인턴 > 담당업무 > 결제", True, True)]


def test_long_text_shows_only_changed_words():
    before = "가 " * 60 + "정확도 90% 달성 " + "나 " * 60
    assert difference(before, before.replace("90%", "95%")) == "'90% 달성 나' → '95% 달성 나'"


def test_change_undone_today_is_left_out():
    rows = [
        {"result": {"applied": [applied("31", path, "update")]}}
        for path in ("인턴 > 수상", "인턴 > 상", "인턴 > 수상")
    ]
    saves = read_changes(rows, "20")
    assert summarize(saves[:2], "20") == {"edited": [], "added": []}


@pytest.mark.asyncio
async def test_deleted_text_that_is_back_on_the_map_is_marked(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    await save(ledger, user, 1, applied("31", "인턴 > 배운 점 > 회의 공유", "delete"))
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})

    async def latest():
        result = await registry.execute("map_change_lookup", {"action": "history"}, context)
        assert result.data["today"]["edited"] == result.data["latest"]
        return result.data["latest"][0]

    await ledger.execute("INSERT INTO block VALUES($1,20,1,'인턴',NULL)", user)
    # 다른 활동에 같은 문장이 있어도 이 활동에 있다고 말하지 않는다.
    await ledger.execute("INSERT INTO block VALUES($1,90,80,'회의 공유',NULL)", user)
    assert await latest() == "배운 점의 '회의 공유' 삭제"
    await ledger.execute("INSERT INTO block VALUES($1,32,20,'회의 공유',NULL)", user)
    assert "지금 맵에 같은 문장이 있음" in await latest()


@pytest.mark.asyncio
@pytest.mark.parametrize("group", ["대외활동", "인턴"])
async def test_path_that_starts_with_the_group_is_read_from_the_activity(ledger, group):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    await ledger.execute(
        "INSERT INTO block VALUES($1,1,NULL,$2,NULL),($1,20,1,'인턴',NULL)", user, group
    )
    await save(ledger, user, 1, applied("31", f"{group} > 인턴 > 수상 > 대상", "add"))
    await save(ledger, user, 2, applied("31", f"{group} > 인턴 > 수상 > 대상", "delete"))
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    data = (await registry.execute("map_change_lookup", {"action": "history"}, context)).data
    assert data["latest"] == ["수상의 '대상' 삭제"]
    found = await DeletedTextReader(ledger)(str(user), "20")
    assert found == [DeletedText("31", "인턴 > 수상 > 대상", True, False)]


@pytest.mark.parametrize(
    ("path", "name", "group"),
    [
        # 활동 이름이 기본 카테고리와 같아도 그룹 이름을 활동으로 보지 않는다.
        ("대외활동 > 담당업무 > 수상 > 대상", "담당업무", "대외활동"),
        ("대외활동 > 담당업무 > 수상 > 대상", "담당업무", None),
        ("담당업무 > 수상 > 대상", "담당업무", None),
        ("담당업무 > 담당업무 > 수상 > 대상", "담당업무", "담당업무"),
        # 활동 이름을 바꾸기 전이나 그룹에 넣기 전에 저장한 기록.
        ("인턴 > 수상 > 대상", "인턴", "대외활동"),
        ("대외활동 > 옛 이름 > 수상 > 대상", "새 이름", "대외활동"),
    ],
)
def test_category_is_read_when_names_overlap(path, name, group):
    rows = [{"result": {"applied": [applied("31", path, "add")]}}]
    change = read_changes(rows, "20", ActivityPlace(name, group))[0][0]
    assert (change.category, change.text) == ("수상", "대상")


@pytest.mark.asyncio
async def test_deleted_path_is_right_when_activity_is_named_like_a_category(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    await ledger.execute(
        "INSERT INTO block VALUES($1,1,NULL,'대외활동',NULL),($1,20,1,'담당업무',NULL)", user
    )
    await save(ledger, user, 1, applied("31", "대외활동 > 담당업무 > 수상 > 대상", "delete"))
    found = await DeletedTextReader(ledger)(str(user), "20")
    # 되살리기는 활동 이름부터 시작하는 이 경로를 지금 맵에서 따라간다.
    assert found == [DeletedText("31", "담당업무 > 수상 > 대상", True, False)]


def test_old_activity_name_is_found_by_the_fixed_category():
    rows = [{"result": {"applied": [applied("31", "대외활동 > 옛 이름 > 담당업무 > 결제", "add")]}}]
    change = read_changes(rows, "20", ActivityPlace("새 이름", None))[0][0]
    assert (change.category, change.text) == ("담당업무", "결제")


def test_update_without_earlier_record_is_not_called_new():
    def today(action):
        rows = [{"result": {"applied": [applied("31", "인턴 > 수상 > 대상", action)]}}]
        return summarize(read_changes(rows, "20"), "20")

    assert today("update") == {"edited": ["수상의 '대상' 수정"], "added": []}
    assert today("move") == {"edited": ["'대상'을 수상(으)로 이동"], "added": []}


@pytest.mark.asyncio
async def test_moved_child_is_not_counted_when_parent_is_deleted(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    await save(ledger, user, 1, applied("31", "인턴 > 수상 > 대상 > 상금", "add"))
    await save(ledger, user, 2, applied("31", "인턴 > 배운 점 > 상금", "move"))
    await save(ledger, user, 3, applied("30", "인턴 > 수상 > 대상", "delete"))
    found = await DeletedTextReader(ledger)(str(user), "20")
    assert found == [DeletedText("30", "인턴 > 수상 > 대상", True, False)]


@pytest.mark.asyncio
async def test_today_keeps_changes_older_than_the_first_page(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    await save(ledger, user, 1, applied("30", "인턴 > 수상 > 대상", "delete"))
    for second in range(2, 124):
        await save(ledger, user, second, applied("31", f"인턴 > 수상 > 상 {second}", "update"))
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    data = (await registry.execute("map_change_lookup", {"action": "history"}, context)).data
    assert "수상의 '대상' 삭제" in data["today"]["edited"]
    assert "today_partial" not in data


@pytest.mark.asyncio
async def test_large_today_is_shortened_and_marked(ledger):
    context, _ = lookup_scope()
    user = int(context.request.user_id)
    items = [applied(str(i), f"인턴 > 수상 > 상 {i}", "delete") for i in range(100, 140)]
    await save(ledger, user, 1, *items)
    registry = ToolRegistry({"map_change_lookup": build_map_change_lookup(ledger)})
    small = replace(
        context, fits=lambda result, ratio=0.0: len(result.data.get("today", {})["edited"]) <= 10
    )
    data = (await registry.execute("map_change_lookup", {"action": "history"}, small)).data
    assert len(data["today"]["edited"]) == 10 and data["today_partial"] is True
    assert "일부라고" in data["notice"]
