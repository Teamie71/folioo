"""프로그램 설명: 경험정리 조회 도구 검증

작성자: 최진혁
최초 작성일: 2026.12.18
"""

import json
import os
from collections.abc import AsyncIterator
from dataclasses import replace
from uuid import uuid4

import asyncpg
import pytest
import pytest_asyncio
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import DraftState
from features.experience_agent.errors import MapNotInitializedError
from features.experience_agent.integrations.map.map_lookup import (
    LookupBlock,
    MapLookupRepository,
    MapView,
)
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.experience_lookup import tool as lookup_tool
from features.experience_agent.tools.experience_lookup.tool import (
    ExperienceLookupInput,
    ExperienceLookupTool,
)


def _context(fits=None) -> ToolExecutionContext:
    return ToolExecutionContext(
        request=ContextRequest(
            user_id="85",
            session_id=uuid4(),
            activity_id="200",
            request_id=uuid4(),
            message_id=1,
            user_message="결제 오류 경험 찾아줘",
        ),
        activity=CurrentActivity(
            user_id="85",
            activity_id="200",
            name="커머스 리뉴얼",
            activity_version=7,
            map_version=42,
        ),
        tool_call_id="call_1",
        sources=(),
        draft=DraftState(),
        fits=fits,
    )


@pytest_asyncio.fixture
async def map_pool(clean_db: asyncpg.Pool) -> AsyncIterator[asyncpg.Pool]:
    """메인 서버 소유 맵 테이블을 일회용 테스트 스키마에만 만든다."""
    schema = "fo250_map_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=3,
        server_settings={"search_path": schema},
    )
    try:
        await pool.execute("""
            CREATE TABLE experience_map(user_id bigint PRIMARY KEY,map_version bigint);
            CREATE TABLE block_kind(kind text PRIMARY KEY,is_text_editable boolean,is_deletable boolean);
            CREATE TABLE block(id bigint PRIMARY KEY,user_id bigint,parent_id bigint,level int,
                               kind text,position int,content text);
            CREATE TABLE experience_meta(block_id bigint PRIMARY KEY,activity_version bigint);
            INSERT INTO experience_map VALUES(85,42),(86,100);
            INSERT INTO block_kind VALUES
                ('GROUP',true,true),('GROUP_UNCATEGORIZED',false,false),('EXPERIENCE',true,true),
                ('SECTION_ACHIEVEMENT',false,true),('SECTION_PROBLEM_SOLVING',false,true),
                ('CONTENT',true,true);
            INSERT INTO block VALUES
                (10,85,NULL,1,'GROUP',0,'프로젝트'),
                (11,85,NULL,1,'GROUP_UNCATEGORIZED',1,NULL),
                (200,85,10,2,'EXPERIENCE',0,'커머스 리뉴얼'),
                (201,85,10,2,'EXPERIENCE',1,'인턴'),
                (300,85,200,3,'SECTION_PROBLEM_SOLVING',1,NULL),
                (301,85,200,3,'SECTION_ACHIEVEMENT',0,NULL),
                (3701,85,300,4,'CONTENT',0,'결제 오류 대응: 결제 오류 원인 분석'),
                (3801,85,3701,5,'CONTENT',0,'중복 요청으로 결제 실패'),
                (3802,85,3701,5,'CONTENT',1,'재시도 로직 구현'),
                (3702,85,301,4,'CONTENT',0,NULL),
                (310,85,201,3,'CONTENT',0,'결제 정산 자동화'),
                (900,86,NULL,1,'GROUP',0,'다른 사용자'),
                (901,86,900,2,'EXPERIENCE',0,'다른 사람의 결제 오류');
            INSERT INTO experience_meta VALUES(200,7),(201,2),(901,9);
        """)
        yield pool
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


async def _call(tool, **arguments):
    return (await tool(ExperienceLookupInput(**arguments), _context())).data


@pytest.mark.asyncio
async def test_search_returns_snippet_path_and_activity_versions(map_pool, monkeypatch):
    # 결과가 길 때처럼 조각으로 받는다.
    monkeypatch.setattr(lookup_tool, "FULL_TEXT_CHARS", -1)
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="search", query="결제  오류")

    assert data["status"] == "ok" and data["map_version"] == 42
    # 다른 사용자의 '결제 오류'는 찾지 않는다.
    assert [r["block_id"] for r in data["records"]] == ["3701"]
    record = data["records"][0]
    assert record["snippet"].startswith("결제 오류 대응") and "content" not in record
    assert record["activity_id"] == "200"
    assert [p["block_id"] for p in record["path"]] == ["10", "200", "300", "3701"]
    assert data["activity_versions"] == {"200": 7}

    content = await _call(tool, action="search", query="결제", detail="content")
    # 트리 순서: 커머스 리뉴얼의 하위 블록이 인턴보다 앞선다.
    assert [r["block_id"] for r in content["records"]] == ["3701", "3801", "310"]
    assert content["records"][0]["content"] == "결제 오류 대응: 결제 오류 원인 분석"
    assert content["activity_versions"] == {"200": 7, "201": 2}
    assert any("커머스 리뉴얼, " in notice for notice in content["notices"])


@pytest.mark.asyncio
async def test_short_search_result_returns_whole_sentence(map_pool):
    text = "앞부분 " * 20 + "정확도 99.4% 달성" + " 뒷부분" * 20
    await map_pool.execute("UPDATE block SET content=$1 WHERE id=3701", text)
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    (record,) = (await _call(tool, action="search", query="99.4%"))["records"]
    assert record["content"] == text and "snippet" not in record


@pytest.mark.asyncio
async def test_search_scope_and_empty_result(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    scoped = await _call(tool, action="search", query="결제", activity_id="201")
    assert [r["block_id"] for r in scoped["records"]] == ["310"]
    assert scoped["query_scope"]["activity_id"] == "201"

    group = await _call(tool, action="search", query="인턴", group_id="10")
    assert [r["block_id"] for r in group["records"]] == ["201"]
    # 그룹 자체에는 활동 버전을 붙이지 않는다.
    groups = await _call(tool, action="search", query="프로젝트")
    assert groups["records"][0]["activity_id"] is None and groups["activity_versions"] == {}

    empty = await _call(tool, action="search", query="없는 경험")
    assert empty["status"] == "ok" and empty["records"] == [] and empty["has_more"] is False
    assert "검색 결과가 없습니다" in empty["notices"][0]

    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="search", query="결제", group_id="10", activity_id="901")
    assert error.value.code == "target_not_found"
    await map_pool.execute("INSERT INTO block VALUES(12,85,NULL,1,'GROUP',2,'빈 그룹')")
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="search", query="결제", group_id="12", activity_id="200")
    assert error.value.code == "invalid_relation"


@pytest.mark.asyncio
async def test_read_activity_tree_order_category_and_depth(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="read_activity", activity_id="200")
    assert [r["block_id"] for r in data["records"]] == [
        "200",
        "301",
        "3702",
        "300",
        "3701",
        "3801",
        "3802",
    ]
    assert data["activity_versions"] == {"200": 7}
    # 비어 있는 블록은 내용을 지어내지 않는다.
    assert data["records"][2]["content"] is None

    category = await _call(tool, action="read_activity", activity_id="200", category_id="300")
    assert [r["block_id"] for r in category["records"]] == ["200", "300", "3701", "3801", "3802"]
    shallow = await _call(tool, action="read_activity", activity_id="200", max_depth=3)
    assert [r["block_id"] for r in shallow["records"]] == ["200", "301", "300"]

    for arguments, code in (
        ({"activity_id": "200", "category_id": "310"}, "invalid_relation"),
        ({"activity_id": "300"}, "invalid_target"),
        ({"activity_id": "901"}, "target_not_found"),
    ):
        with pytest.raises(ToolDispatchError) as error:
            await _call(tool, action="read_activity", **arguments)
        assert error.value.code == code


@pytest.mark.asyncio
async def test_read_block_with_and_without_children(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    only = await _call(tool, action="read_block", block_id="3701")
    assert [r["block_id"] for r in only["records"]] == ["3701"]
    assert only["records"][0]["activity_id"] == "200"

    children = await _call(tool, action="read_block", block_id="3701", include_children=True)
    assert [r["content"] for r in children["records"]] == [
        "결제 오류 대응: 결제 오류 원인 분석",
        "중복 요청으로 결제 실패",
        "재시도 로직 구현",
    ]
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="read_block", block_id="901")
    assert error.value.code == "target_not_found"


@pytest.mark.asyncio
async def test_cursor_reads_without_gaps_and_requires_same_conditions_and_version(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    seen: list[str] = []
    cursor = None
    while True:
        data = await _call(tool, action="read_activity", activity_id="200", limit=3, cursor=cursor)
        seen += [r["block_id"] for r in data["records"]]
        if not data["has_more"]:
            assert data["next_cursor"] is None
            break
        cursor = data["next_cursor"]
    assert seen == ["200", "301", "3702", "300", "3701", "3801", "3802"]

    first = await _call(tool, action="read_activity", activity_id="200", limit=3)
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="read_activity", activity_id="201", cursor=first["next_cursor"])
    assert error.value.code == "invalid_cursor"

    await map_pool.execute("UPDATE experience_map SET map_version=43 WHERE user_id=85")
    with pytest.raises(ToolDispatchError) as error:
        await _call(
            tool, action="read_activity", activity_id="200", limit=3, cursor=first["next_cursor"]
        )
    assert error.value.code == "map_changed"


class _FakeRepository:
    def __init__(self, *outcomes) -> None:
        self.outcomes = list(outcomes)
        self.calls = 0

    async def read_map(self, user_id: int) -> MapView:
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


def _view(count: int) -> MapView:
    blocks = {
        "1": LookupBlock("1", None, 1, "GROUP", 0, "그룹", True, True),
        "2": LookupBlock("2", "1", 2, "EXPERIENCE", 0, "활동", True, True),
    }
    for index in range(count):
        block_id = str(100 + index)
        blocks[block_id] = LookupBlock(block_id, "2", 3, "CONTENT", index, "성과", True, True)
    return MapView(map_version=5, blocks=blocks, activity_versions={"2": 3})


@pytest.mark.asyncio
async def test_transient_db_error_is_retried_once():
    repository = _FakeRepository(ConnectionError(), _view(1))
    tool = ExperienceLookupTool(repository, retry_delay=0)
    data = await _call(tool, action="read_activity", activity_id="2")
    assert repository.calls == 2 and data["status"] == "ok"

    failing = ExperienceLookupTool(
        _FakeRepository(ConnectionError(), ConnectionError()), retry_delay=0
    )
    with pytest.raises(ToolDispatchError) as error:
        await _call(failing, action="read_activity", activity_id="2")
    assert error.value.code == "lookup_failed"

    missing = _FakeRepository(MapNotInitializedError())
    with pytest.raises(ToolDispatchError) as error:
        await _call(ExperienceLookupTool(missing), action="read_activity", activity_id="2")
    assert error.value.code == "map_not_found" and missing.calls == 1


@pytest.mark.asyncio
async def test_page_shrinks_to_fit_remaining_input_budget():
    tool = ExperienceLookupTool(_FakeRepository(_view(10)))

    def fits(result, keep_ratio):
        return len(result.data["records"]) <= 3

    data = (
        await tool(ExperienceLookupInput(action="read_activity", activity_id="2"), _context(fits))
    ).data
    assert 1 <= len(data["records"]) <= 3 and data["has_more"] is True
    assert data["next_cursor"]

    def never(result, keep_ratio):
        return False

    with pytest.raises(ToolDispatchError) as error:
        await ExperienceLookupTool(_FakeRepository(_view(1)))(
            ExperienceLookupInput(action="read_block", block_id="2"), _context(never)
        )
    assert error.value.code == "context_full"


@pytest.mark.parametrize(
    "arguments, message",
    [
        ({"action": "search"}, "query"),
        ({"action": "search", "query": "  "}, "query"),
        ({"action": "read_activity"}, "activity_id"),
        ({"action": "read_block"}, "block_id"),
        ({"action": "read_block", "block_id": "1", "max_depth": 3}, "max_depth"),
        ({"action": "read_activity", "activity_id": "1", "include_children": True}, "include"),
        ({"action": "read_activity", "activity_id": "1", "detail": "content"}, "detail"),
        ({"action": "read_activity", "activity_id": "1", "max_depth": 6}, "max_depth"),
    ],
)
@pytest.mark.asyncio
async def test_invalid_inputs_are_rejected_before_lookup(arguments, message):
    called = []

    async def handler(arguments, context):
        called.append(arguments)

    registry = ToolRegistry({"experience_lookup": handler})
    with pytest.raises(ToolDispatchError, match=message):
        await registry.execute("experience_lookup", arguments, _context())
    assert called == []


@pytest.mark.asyncio
async def test_fixed_category_names_are_shown_and_searchable(map_pool, monkeypatch):
    """내용이 비어 있는 기본 카테고리는 화면 이름으로 경로에 보이고 검색된다. 원문은 바꾸지 않는다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    found = await _call(tool, action="search", query="결제 오류")
    assert [p["name"] for p in found["records"][0]["path"]] == [
        "프로젝트",
        "커머스 리뉴얼",
        "문제해결",
        "결제 오류 대응: 결제 오류 원인 분석",
    ]

    category = await _call(tool, action="search", query="성과", detail="content")
    record = category["records"][0]
    assert record["block_id"] == "301" and record["content"] is None
    assert record["name"] == "주요성과"
    monkeypatch.setattr(lookup_tool, "FULL_TEXT_CHARS", -1)
    snippet = await _call(tool, action="search", query="성과")
    assert snippet["records"][0]["snippet"] == "주요성과"

    tree = await _call(tool, action="read_activity", activity_id="200", max_depth=3)
    names = {r["block_id"]: r.get("name") for r in tree["records"]}
    assert names == {"200": None, "301": "주요성과", "300": "문제해결"}


@pytest.mark.asyncio
async def test_wrong_id_kind_error_tells_which_input_to_use(map_pool):
    """활동 ID를 group_id에 넣는 식의 실수에 실제 종류와 맞는 입력 항목을 알려준다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    cases = (
        ({"action": "search", "query": "결제", "group_id": "200"}, "activity_id"),
        ({"action": "read_activity", "activity_id": "10"}, "group_id"),
        ({"action": "read_activity", "activity_id": "200", "category_id": "3701"}, "block_id"),
    )
    for arguments, hint in cases:
        with pytest.raises(ToolDispatchError) as error:
            await _call(tool, **arguments)
        assert error.value.code == "invalid_target" and hint in error.value.message


@pytest.mark.asyncio
async def test_long_path_names_are_shortened_but_content_is_kept(map_pool):
    """경로의 긴 블록 이름은 앞부분만 두고, 결과의 원문 content는 그대로 준다."""
    long_text = "가" * 100
    await map_pool.execute("UPDATE block SET content=$1 WHERE id=3701", long_text)
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="read_block", block_id="3801")
    [record] = data["records"]
    assert record["path"][-2]["name"] == "가" * 40 + "…"
    child = await _call(tool, action="read_block", block_id="3701")
    assert child["records"][0]["content"] == long_text


@pytest.mark.asyncio
async def test_partial_page_notice_tells_remaining_count(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="read_activity", activity_id="200", limit=3)
    assert "전체 7개 중 1~3번째" in data["notices"][-1] and "남은 4개" in data["notices"][-1]


@pytest.mark.asyncio
async def test_search_result_tells_there_is_more_below(map_pool):
    """검색으로 찾은 블록 아래에 내용이 있으면 개수와 함께 read_block으로 읽으라고 안내한다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="search", query="결제 오류")
    record = data["records"][0]
    assert record["children"] == {"count": 2, "with_content": 2}
    assert any("read_block" in notice for notice in data["notices"])

    leaf = await _call(tool, action="search", query="재시도")
    assert "children" not in leaf["records"][0]
    assert not any("read_block" in notice for notice in leaf["notices"])
    full = await _call(tool, action="read_block", block_id="3701", include_children=True)
    assert not any("read_block" in notice for notice in full["notices"])


@pytest.mark.asyncio
async def test_wrong_id_hint_gives_ids_to_use_next(map_pool):
    """잘못 넣은 ID 안내에 바로 고쳐 부를 수 있는 실제 ID를 담는다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="search", query="결제", group_id="200")
    assert "그룹 ID는 10" in error.value.message
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="read_activity", activity_id="10")
    assert "200(커머스 리뉴얼), 201(인턴)" in error.value.message
    await map_pool.execute("INSERT INTO block VALUES(12,85,NULL,1,'GROUP',2,'빈 그룹')")
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="read_activity", activity_id="12")
    assert "활동이 없습니다" in error.value.message


@pytest.mark.asyncio
async def test_search_ignores_spacing_differences(map_pool, monkeypatch):
    """'결제오류'·'재 시도'처럼 띄어쓰기만 달라도 찾고, 발췌는 원문 그대로 준다."""
    monkeypatch.setattr(lookup_tool, "FULL_TEXT_CHARS", -1)
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="search", query="재 시 도")
    assert [record["block_id"] for record in data["records"]] == ["3802"]
    assert data["records"][0]["snippet"] == "재시도 로직 구현"
    data = await _call(tool, action="search", query="결제오류", activity_id="200")
    assert data["records"][0]["block_id"] == "3701"
    assert "결제 오류" in data["records"][0]["snippet"]


@pytest.mark.asyncio
async def test_default_page_size_depends_on_action(map_pool):
    """검색은 30개, 읽기는 100개를 기본으로 한 번에 돌려준다."""
    values = ",".join(f"({4000 + i},85,301,4,'CONTENT',{i + 1},'결제 메모 {i}')" for i in range(40))
    await map_pool.execute(f"INSERT INTO block VALUES {values}")
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    search = await _call(tool, action="search", query="결제 메모")
    assert search["returned"] == {"from": 1, "to": 30, "total": 40} and search["has_more"]
    read = await _call(tool, action="read_activity", activity_id="200")
    assert read["returned"]["to"] == read["returned"]["total"] and not read["has_more"]


@pytest.mark.asyncio
async def test_group_and_activity_names_are_resolved_to_ids(map_pool):
    """이름으로 말한 그룹·활동을 띄어쓰기·대소문자와 관계없이 ID로 바꿔 그 범위에서 찾는다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="search", query="결제", group_name="프로젝트")
    assert (
        data["query_scope"]["group_id"] == "10" and data["query_scope"]["group_name"] == "프로젝트"
    )
    data = await _call(tool, action="search", query="결제", activity_name="커머스")
    assert data["query_scope"]["activity_id"] == "200"
    assert {record["activity_id"] for record in data["records"]} == {"200"}
    read = await _call(tool, action="read_activity", activity_name="커머스리뉴얼", max_depth=3)
    assert read["records"][0]["block_id"] == "200"
    # 이어 읽기는 이름으로 넣은 같은 입력에 묶인다.
    first = await _call(tool, action="read_activity", activity_name="커머스 리뉴얼", limit=2)
    second = await _call(
        tool,
        action="read_activity",
        activity_name="커머스 리뉴얼",
        limit=2,
        cursor=first["next_cursor"],
    )
    assert second["returned"]["from"] == 3


@pytest.mark.asyncio
async def test_unknown_or_ambiguous_names_list_candidates(map_pool):
    """이름이 없으면 있는 목록을, 여럿이면 후보를 ID와 함께 알리고 다른 사용자 것은 보이지 않는다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="search", query="결제", group_name="삼성화재")
    assert error.value.code == "target_not_found"
    assert "10(프로젝트)" in error.value.message and "미분류" in error.value.message
    assert "다른 사용자" not in error.value.message
    # 활동 이름을 group_name에 넣으면 같은 이름의 활동을 알려준다.
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="search", query="결제", group_name="커머스")
    assert error.value.code == "invalid_target" and "200(커머스 리뉴얼)" in error.value.message
    assert "activity_name" in error.value.message
    await map_pool.execute("INSERT INTO block VALUES(202,85,10,2,'EXPERIENCE',2,'커머스 운영')")
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="search", query="결제", activity_name="커머스")
    assert error.value.code == "ambiguous_target"
    assert "200(커머스 리뉴얼)" in error.value.message and "202(커머스 운영)" in error.value.message
    # 다른 그룹에 같은 이름의 활동이 있어도, 그룹을 함께 말하면 그 그룹 안에서 고른다.
    await map_pool.execute("INSERT INTO block VALUES(12,85,NULL,1,'GROUP',3,'사이드')")
    await map_pool.execute("INSERT INTO block VALUES(203,85,12,2,'EXPERIENCE',1,'커머스 리뉴얼')")
    data = await _call(
        tool, action="search", query="결제", group_name="프로젝트", activity_name="커머스 리뉴얼"
    )
    assert data["query_scope"]["activity_id"] == "200"


def test_name_and_id_for_the_same_target_are_not_mixed():
    with pytest.raises(ValidationError, match="하나만"):
        ExperienceLookupInput(action="search", query="결제", group_id="10", group_name="프로젝트")
    with pytest.raises(ValidationError, match="activity_name"):
        ExperienceLookupInput(action="read_activity")
    with pytest.raises(ValidationError, match="group_name"):
        ExperienceLookupInput(action="read_block", block_id="3701", group_name="프로젝트")
    with pytest.raises(ValidationError, match="이름을 넣어야"):
        ExperienceLookupInput(action="search", query="결제", group_name="   ")


@pytest.mark.asyncio
async def test_structure_only_read_says_deeper_content_is_left_out(map_pool):
    """구조만 읽으면 빠진 하위 내용 수를 알려 비어 있다고 오해하지 않게 한다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="read_activity", activity_id="200", max_depth=3)
    assert all(record["level"] <= 3 for record in data["records"])
    assert any("max_depth 3보다 깊은 블록" in notice for notice in data["notices"])
    assert any("비어 있다는 뜻이 아닙니다" in notice for notice in data["notices"])
    full = await _call(tool, action="read_activity", activity_id="200")
    assert not any("max_depth" in notice for notice in full["notices"])
    # 활동만 남는 max_depth 2도 카테고리까지는 보여준다.
    shallow = await _call(tool, action="read_activity", activity_id="200", max_depth=2)
    assert [r["block_id"] for r in shallow["records"]] == [r["block_id"] for r in data["records"]]
    assert shallow["query_scope"]["max_depth"] == 3


@pytest.mark.asyncio
async def test_results_show_readable_block_type_instead_of_internal_code(map_pool):
    """내부 kind 코드(SECTION_… 등)는 결과에 나오지 않고 그룹·활동·카테고리·내용으로 보인다."""
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    data = await _call(tool, action="read_activity", activity_id="200")
    assert "kind" not in json.dumps(data)
    types = {record["type"] for record in data["records"]}
    assert {"활동", "카테고리", "내용"} <= types
    assert [step["type"] for step in data["records"][-1]["path"]][:2] == ["그룹", "활동"]


@pytest.mark.asyncio
async def test_search_ignores_marks_then_falls_back_to_words(map_pool):
    await map_pool.execute("""
        INSERT INTO block VALUES
            (302,85,200,3,'CONTENT',2,'수상·장학'),
            (3901,85,302,4,'CONTENT',0,'팀 회의 때 매주 진행 상황을 표로 정리해 공유'),
            (3902,85,302,4,'CONTENT',1,'응답 속도 3-4초로 단축')
    """)
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    for query in ("수상-장학", "수상장학", "수상 장학"):
        data = await _call(tool, action="search", query=query)
        assert [r["block_id"] for r in data["records"]] == ["302"], query
    for query in ("매주 진행 상황 공유", "팀 회의 때 매주 진행 상황을 표로 정리해서 공유했어"):
        data = await _call(tool, action="search", query=query)
        assert [r["block_id"] for r in data["records"]] == ["3901"], query
        assert any("비슷한 결과" in notice for notice in data["notices"])
    # 숫자 사이의 기호는 뜻이 있어 무시하지 않고, 한 단어만 겹치는 문장은 담지 않는다.
    for query in ("34초", "매주 봉사 활동 참여"):
        assert (await _call(tool, action="search", query=query))["records"] == [], query


@pytest.mark.asyncio
async def test_empty_search_lists_categories_and_opinion_request_gets_guidance(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    empty = await _call(tool, action="search", query="양자역학")
    assert any("'커머스 리뉴얼'의 카테고리: 주요성과, 문제해결" in n for n in empty["notices"])

    context = _context()
    request = context.request.model_copy(update={"user_message": "재시도 로직 지워도 될까?"})
    arguments = ExperienceLookupInput(action="search", query="재시도 로직")
    result = await tool(arguments, replace(context, request=request))
    assert any("의견" in notice for notice in result.data["notices"])


@pytest.mark.asyncio
async def test_search_gives_edit_input_for_spoken_change(map_pool):
    tool = ExperienceLookupTool(MapLookupRepository(map_pool))
    context = _context()

    async def notices(message):
        request = context.request.model_copy(update={"user_message": message})
        arguments = ExperienceLookupInput(action="search", query="결제")
        return (await tool(arguments, replace(context, request=request))).data["notices"]

    found = await notices("결제 실패를 카드 결제 실패로 바꿔줘")
    assert any("target_id=3801" in n and 'content="카드 결제 실패"' in n for n in found)
    assert not any(
        "target_id" in n for n in await notices("결제 실패를 카드 결제 실패로 바꾸면 어때?")
    )
    # 다른 활동(인턴)의 문장은 편집할 수 없으므로 안내하지 않는다.
    assert not any("target_id" in n for n in await notices("결제 정산을 카드 결제 정산으로 바꿔줘"))


@pytest.mark.asyncio
async def test_activity_name_change_is_not_guided_to_update(map_pool):
    context = _context()
    message = "커머스 리뉴얼을 커머스 리뉴얼 프로젝트로 바꿔줘"
    request = context.request.model_copy(update={"user_message": message})
    result = await ExperienceLookupTool(MapLookupRepository(map_pool))(
        ExperienceLookupInput(action="search", query="커머스 리뉴얼"),
        replace(context, request=request),
    )
    assert not any("action=update" in notice for notice in result.data["notices"])
