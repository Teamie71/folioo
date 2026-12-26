"""프로그램 설명: 대화 조회(conversation_lookup) 검증

작성자: 최진혁
최초 작성일: 2026.12.19
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 한 말 전체를 시간순 목록으로 돌려주는 동작과 되풀이한 말 묶기 검증 추가 [FO-256] |
"""

import json
import os
from collections.abc import AsyncIterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import asyncpg
import pytest
import pytest_asyncio
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import DraftState
from features.experience_agent.storage.conversations import ConversationRepository
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.conversation_lookup.tool import (
    READ_PART_CHARS,
    ConversationLookupInput,
    ConversationLookupTool,
    _excerpt,
)

CURRENT = UUID("00000000-0000-0000-0000-000000000004")
S_CURRENT = uuid4()
S_OTHER = uuid4()
S_DELETED = uuid4()
S_STRANGER = uuid4()
FILE_ID = str(uuid4())
BASE = datetime(2026, 12, 1, tzinfo=UTC)


def _context(fits=None) -> ToolExecutionContext:
    return ToolExecutionContext(
        request=ContextRequest(
            user_id="85",
            session_id=S_CURRENT,
            activity_id="200",
            request_id=CURRENT,
            message_id=4,
            user_message="전에 말한 주문 처리 시간 개선 성과가 뭐였지?",
        ),
        activity=CurrentActivity(
            user_id="85", activity_id="200", name="커머스 리뉴얼", activity_version=1, map_version=1
        ),
        tool_call_id="call_1",
        sources=(),
        draft=DraftState(),
        fits=fits,
    )


async def _insert(pool, id_, session, text, responses=(), *, user=85, status="completed", **kw):
    await pool.execute(
        """
        INSERT INTO ai_experience_message
            (id, user_id, session_id, request_id, user_message, ai_responses, attachments,
             status, channel, created_at)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, 'WEB', $9)
        """,
        id_,
        user,
        session,
        kw.get("request_id", uuid4()),
        text,
        json.dumps(list(responses), ensure_ascii=False),
        json.dumps(kw.get("attachments", []), ensure_ascii=False),
        status,
        kw.get("created_at", BASE + timedelta(hours=id_)),
    )


@pytest_asyncio.fixture
async def chat_pool(clean_db: asyncpg.Pool) -> AsyncIterator[asyncpg.Pool]:
    """대화·맵 테이블을 일회용 테스트 스키마에만 만든다."""
    schema = "fo251_chat_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=3,
        server_settings={"search_path": schema},
    )
    try:
        await pool.execute("""
            CREATE TABLE block(id bigint PRIMARY KEY, user_id bigint, kind text, content text);
            CREATE TABLE ai_experience_session(
                user_id bigint, block_id bigint, session_id uuid UNIQUE,
                PRIMARY KEY (user_id, block_id));
            CREATE TABLE ai_experience_message(
                id bigserial PRIMARY KEY, user_id bigint NOT NULL, session_id uuid NOT NULL,
                request_id uuid NOT NULL, user_message text,
                ai_responses jsonb NOT NULL DEFAULT '[]', attachments jsonb NOT NULL DEFAULT '[]',
                status varchar(16) NOT NULL, can_revert boolean, channel text NOT NULL,
                created_at timestamptz NOT NULL);
            INSERT INTO block VALUES
                (200, 85, 'EXPERIENCE', '커머스 리뉴얼'),
                (201, 85, 'EXPERIENCE', '인턴'),
                (901, 86, 'EXPERIENCE', '다른 사람 활동');
        """)
        await pool.executemany(
            "INSERT INTO ai_experience_session VALUES ($1, $2, $3)",
            [
                (85, 200, S_CURRENT),
                (85, 201, S_OTHER),
                # 맵에서 삭제된 활동의 대화방은 조회하지 않는다.
                (85, 202, S_DELETED),
                (86, 901, S_STRANGER),
            ],
        )
        attachment = {"attachment_id": FILE_ID, "filename": "성과.pdf", "content_type": "pdf"}
        await _insert(pool, 1, S_CURRENT, "반복 주문 확인 업무를 자동화했어", ["좋아요"])
        await _insert(
            pool,
            2,
            S_CURRENT,
            "주문 처리 시간을 30% 줄였어",
            ["대단해요", "어떻게 줄였나요?"],
            attachments=[attachment, {"filename": "메모.txt"}],
        )
        await _insert(pool, 3, S_CURRENT, "배포 자동화도 했어", ["실패"], status="failed")
        await _insert(
            pool, 4, S_CURRENT, "전에 말한 주문 처리 시간", request_id=CURRENT, status="running"
        )
        await _insert(
            pool, 5, S_OTHER, "인턴 때 주문 처리 시간 개선 아이디어 냈어", ["비공개 AI 답"]
        )
        await _insert(pool, 6, S_DELETED, "삭제된 활동의 주문 처리 시간")
        await _insert(pool, 7, S_STRANGER, "남의 주문 처리 시간", user=86)
        await pool.execute("SELECT setval('ai_experience_message_id_seq', 100)")
        yield pool
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


def _tool(pool, page_size=10) -> ConversationLookupTool:
    """목록에 담지 못할 만큼 많을 때 쓰는 검색만 확인한다."""
    return ConversationLookupTool(
        ConversationRepository(pool), retry_delay=0, list_max_rows=0, page_size=page_size
    )


def _list_tool(pool) -> ConversationLookupTool:
    return ConversationLookupTool(ConversationRepository(pool), retry_delay=0)


def _said(data) -> list[tuple[str, list[int]]]:
    return [
        (a["activity_name"], [m["message_id"] for m in a["messages"]]) for a in data["activities"]
    ]


async def _call(tool, context=None, **arguments):
    return (await tool(ConversationLookupInput(**arguments), context or _context())).data


def _ids(data) -> list[int]:
    return [r["message_id"] for r in data["records"]]


@pytest.mark.asyncio
async def test_search_current_activity_returns_user_text_and_source(chat_pool):
    data = await _call(_tool(chat_pool), action="search", query="주문 처리 시간")

    # 현재 요청(4)·다른 활동(5)·삭제된 활동(6)·다른 사용자(7)는 찾지 않는다.
    assert data["status"] == "ok" and data["has_more"] is False and data["next_cursor"] is None
    # 세 단어가 모두 맞는 2가 먼저, "주문"만 맞는 1이 뒤에 온다.
    assert _ids(data) == [2, 1]
    assert [r["matched_terms"] for r in data["records"]] == [3, 1]
    assert data["query_scope"]["terms"] == ["주문", "처리", "시간"]
    assert not any("모든 검색어" in n for n in data["notices"])
    partial = await _call(_tool(chat_pool), action="search", query="해외 주문")
    assert _ids(partial) == [2, 1] and any("모든 검색어" in n for n in partial["notices"])
    record = data["records"][0]
    assert record["role"] == "user" and record["text"] == "주문 처리 시간을 30% 줄였어"
    assert record["activity_id"] == "200" and record["activity_name"] == "커머스 리뉴얼"
    assert record["session_id"] == str(S_CURRENT) and record["turn_status"] == "completed"
    assert "대단해요" not in json.dumps(data, ensure_ascii=False)
    # 첨부는 ID·원래 요청 ID·파일명·형식만, 없는 ID는 채우지 않는다.
    assert record["attachments"] == [
        {
            "attachment_id": FILE_ID,
            "request_id": record["request_id"],
            "filename": "성과.pdf",
            "content_type": "pdf",
        },
        {
            "attachment_id": None,
            "request_id": record["request_id"],
            "filename": "메모.txt",
            "content_type": None,
        },
    ]
    assert data["query_scope"]["scope"] == "current"


@pytest.mark.asyncio
async def test_search_scopes_only_reach_owned_live_activities(chat_pool):
    tool = _tool(chat_pool)
    everywhere = await _call(tool, action="search", query="주문 처리 시간", scope="all")
    assert [r["is_current_activity"] for r in everywhere["records"]] == [False, True, True]
    # 맞은 수가 같으면 최신 발언부터.
    assert _ids(everywhere) == [5, 2, 1]
    assert everywhere["records"][0]["activity_name"] == "인턴"

    other = await _call(tool, action="search", query="주문", scope="activity", activity_id="201")
    assert _ids(other) == [5]

    for hidden in ("202", "901", "999"):
        with pytest.raises(ToolDispatchError) as error:
            await _call(tool, action="search", query="주문", scope="activity", activity_id=hidden)
        assert error.value.code == "target_not_found"


@pytest.mark.asyncio
async def test_search_matching_ignores_spacing_case_width_but_not_wildcards(chat_pool):
    tool = _tool(chat_pool)
    assert _ids(await _call(tool, action="search", query="주문처리  시간")) == [2]
    assert _ids(await _call(tool, action="search", query="３０％")) == [2]
    for literal in ("주문_처리", "30%줄였", "%"):
        data = await _call(tool, action="search", query=literal)
        assert (data["records"] != []) is (literal != "주문_처리")
    # 30%줄였 → 공백을 무시해 일치, % 기호도 글자 그대로만 찾는다.
    assert _ids(await _call(tool, action="search", query="0%")) == [2]
    # 쉼표로 나눈 표현 중 하나라도 맞으면 찾는다.
    assert _ids(await _call(tool, action="search", query="블록체인, 자동화했")) == [1]
    assert _ids(await _call(tool, action="search", query="인원，30%")) == [2]


@pytest.mark.asyncio
async def test_empty_result_is_ok_and_failed_turns_are_flagged(chat_pool):
    tool = _tool(chat_pool)
    empty = await _call(tool, action="search", query="존재하지 않는 표현")
    assert empty["status"] == "ok" and empty["records"] == [] and empty["has_more"] is False
    assert any("검색 결과가 없습니다" in notice for notice in empty["notices"])
    # 저장된 문장을 찾는 질문이면 맵으로 넘어가게 안내한다.
    assert any("experience_lookup search" in notice for notice in empty["notices"])
    # 다른 말로 물어도 뜻으로 고를 수 있게 같은 활동의 최근 발언만 최신순으로 보여 준다.
    recent = empty["recent_messages"]
    everything = await _call(tool, action="search", query="존재하지 않는 표현", scope="all")
    assert recent and len(recent) <= 10
    assert [item["message_id"] for item in recent] == sorted(
        (item["message_id"] for item in recent), reverse=True
    )
    assert {item["activity_name"] for item in recent} == {"커머스 리뉴얼"}
    assert {item["activity_name"] for item in everything["recent_messages"]} == {
        "커머스 리뉴얼",
        "인턴",
    }
    assert "recent_messages" not in await _call(tool, action="search", query="배포")

    failed = await _call(tool, action="search", query="배포")
    assert _ids(failed) == [3] and failed["records"][0]["turn_status"] == "failed"
    assert any("저장 성공을 뜻하지 않습니다" in n for n in failed["notices"])


@pytest.mark.asyncio
async def test_search_period_is_start_inclusive_end_exclusive(chat_pool):
    tool = _tool(chat_pool)
    at_two = BASE + timedelta(hours=2)
    data = await _call(
        tool,
        action="search",
        query="주문",
        from_at=at_two,
        to_at=at_two + timedelta(hours=1),
    )
    # 시작 시각은 포함하고 종료 시각은 뺀다.
    assert _ids(data) == [2]
    data = await _call(
        tool,
        action="search",
        query="주문",
        from_at=BASE + timedelta(hours=1),
        to_at=at_two + timedelta(hours=1),
    )
    assert _ids(data) == [2, 1]
    data = await _call(tool, action="search", query="주문", to_at=at_two)
    assert _ids(data) == [1]


@pytest.mark.asyncio
async def test_search_pages_have_no_gap_or_duplicate_and_ignore_new_messages(chat_pool):
    tool = _tool(chat_pool)
    for number in range(23):
        await _insert(chat_pool, 10 + number, S_CURRENT, f"회고 메모 {number}")

    seen: list[int] = []
    data = await _call(tool, action="search", query="회고")
    seen += _ids(data)
    assert data["has_more"] is True and len(seen) == 10
    # 조회 기준점 뒤에 생긴 대화는 같은 조회의 다음 페이지에 섞이지 않는다.
    await _insert(chat_pool, 90, S_CURRENT, "회고 메모 새로 추가")
    while data["has_more"]:
        data = await _call(tool, action="search", query="회고", cursor=data["next_cursor"])
        seen += _ids(data)
    assert seen == list(range(32, 9, -1))

    fresh = await _call(tool, action="search", query="회고")
    assert _ids(fresh)[0] == 90


@pytest.mark.asyncio
async def test_ranked_pages_have_no_gap_or_duplicate(chat_pool):
    tool = _tool(chat_pool, page_size=5)
    for number in range(12):
        words = ("팀 회고", "팀", "회고")[number % 3]
        await _insert(chat_pool, 10 + number, S_CURRENT, f"{words} 기록 {number}")

    seen: list[tuple[int, int]] = []
    data = await _call(tool, action="search", query="팀 회고")
    while True:
        seen += [(r["matched_terms"], r["message_id"]) for r in data["records"]]
        if not data["has_more"]:
            break
        data = await _call(tool, action="search", query="팀 회고", cursor=data["next_cursor"])
    both = [10 + n for n in range(12) if n % 3 == 0]
    one = [10 + n for n in range(12) if n % 3]
    assert seen == [(2, i) for i in sorted(both, reverse=True)] + [
        (1, i) for i in sorted(one, reverse=True)
    ]


@pytest.mark.asyncio
async def test_cursor_is_bound_to_same_conditions(chat_pool):
    tool = _tool(chat_pool, page_size=1)
    for number in range(3):
        await _insert(chat_pool, 10 + number, S_CURRENT, f"회고 {number}")
    first = await _call(tool, action="search", query="회고")
    for changed in ({"query": "회고 1"}, {"limit": 2}, {"scope": "all"}):
        arguments = {"action": "search", "query": "회고", **changed}
        with pytest.raises(ToolDispatchError) as error:
            await _call(tool, cursor=first["next_cursor"], **arguments)
        assert error.value.code == "invalid_cursor"
    with pytest.raises(ToolDispatchError, match="next_cursor"):
        await _call(tool, action="search", query="회고", cursor="garbage")


@pytest.mark.asyncio
async def test_read_current_activity_keeps_roles_and_response_order(chat_pool):
    data = await _call(_tool(chat_pool), action="read", message_id=2)

    assert data["status"] == "ok" and data["has_more"] is False
    rows = [
        (r["message_id"], r["role"], r.get("text") or r.get("ai_response")) for r in data["records"]
    ]
    assert all(("text" in r) is (r["role"] == "user") for r in data["records"])
    # 현재 요청(4)은 뒤 턴에서 빠진다. 한 턴의 여러 AI 응답은 순서대로 둔다.
    assert rows == [
        (1, "user", "반복 주문 확인 업무를 자동화했어"),
        (1, "assistant", "좋아요"),
        (2, "user", "주문 처리 시간을 30% 줄였어"),
        (2, "assistant", "대단해요"),
        (2, "assistant", "어떻게 줄였나요?"),
        (3, "user", "배포 자동화도 했어"),
        (3, "assistant", "실패"),
    ]
    assert [r["is_target"] for r in data["records"]] == [
        False,
        False,
        True,
        True,
        True,
        False,
        False,
    ]
    assert data["coverage"]["turns_before"] == 1 and data["coverage"]["turns_after"] == 1
    assert any("role user의 text만 인용" in n for n in data["notices"])
    assert any("저장 성공을 뜻하지 않습니다" in n for n in data["notices"])

    narrow = await _call(
        _tool(chat_pool), action="read", message_id=2, before_turns=0, after_turns=0
    )
    assert {r["message_id"] for r in narrow["records"]} == {2}


@pytest.mark.asyncio
async def test_read_other_activity_drops_ai_responses(chat_pool):
    found = await _call(_tool(chat_pool), action="search", query="아이디어", scope="all")
    request_id = found["records"][0]["request_id"]
    data = await _call(_tool(chat_pool), action="read", request_id=request_id)

    assert [(r["message_id"], r["role"]) for r in data["records"]] == [(5, "user")]
    assert "비공개 AI 답" not in json.dumps(data, ensure_ascii=False)
    assert data["coverage"]["ai_responses"] == "excluded_other_activity"


@pytest.mark.asyncio
async def test_read_hides_other_users_deleted_activities_and_current_request(chat_pool):
    tool = _tool(chat_pool)
    for message_id in (6, 7, 999):
        with pytest.raises(ToolDispatchError) as error:
            await _call(tool, action="read", message_id=message_id)
        assert error.value.code == "target_not_found"
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, action="read", request_id=str(CURRENT))
    assert error.value.code == "invalid_target"


@pytest.mark.asyncio
async def test_long_text_is_excerpted_in_search_and_paged_in_read(chat_pool):
    tool = _tool(chat_pool)
    long_text = "가" * 9000 + " 핵심 성과 키워드 " + "나" * 12000
    await _insert(chat_pool, 50, S_OTHER, long_text, ["숨길 답"])

    found = await _call(tool, action="search", query="핵심성과", scope="all")
    record = found["records"][0]
    assert found["status"] == "partial" and record["text_complete"] is False
    assert "핵심 성과 키워드" in record["text"] and len(record["text"]) < 400
    assert record["text_length"] == len(long_text)

    texts: list[str] = []
    data = await _call(tool, action="read", message_id=50, before_turns=0)
    assert data["status"] == "partial" and data["has_more"] is True
    texts += [r["text"] for r in data["records"]]
    while data["has_more"]:
        data = await _call(
            tool, action="read", message_id=50, before_turns=0, cursor=data["next_cursor"]
        )
        texts += [r["text"] for r in data["records"]]
    assert data["status"] == "ok"
    assert "".join(texts) == long_text
    assert all(len(text) <= READ_PART_CHARS for text in texts)


def test_excerpt_matches_decomposed_hangul_like_db_search():
    # macOS 등에서 자모로 나뉘어 저장된 원문도 DB 검색처럼 완성형 검색어와 맞춘다.
    decomposed = "x" * 401 + "\u1100\u1161\u11a8" + "y" * 5
    assert _excerpt(decomposed, "각").endswith("x\u1100\u1161\u11a8yyyyy")
    composed = "x" * 401 + "각" + "y" * 5
    assert _excerpt(composed, "\u1100\u1161\u11a8").endswith("x각yyyyy")
    assert _excerpt("x" * 500, "없음") == "x" * 300


@pytest.mark.asyncio
async def test_partial_match_notice_only_when_no_full_match_exists(chat_pool):
    tool = _tool(chat_pool, page_size=1)
    await _insert(chat_pool, 10, S_CURRENT, "팀 회고 정리")
    await _insert(chat_pool, 11, S_CURRENT, "팀 점심")
    first = await _call(tool, action="search", query="팀 회고")
    assert _ids(first) == [10] and not any("모든 검색어" in n for n in first["notices"])
    second = await _call(tool, action="search", query="팀 회고", cursor=first["next_cursor"])
    # 앞 페이지에 모두 맞는 발언이 있었으므로 뒤 페이지에서 "없다"고 안내하지 않는다.
    assert _ids(second) == [11] and not any("모든 검색어" in n for n in second["notices"])


@pytest.mark.asyncio
async def test_shrunk_search_recomputes_excerpt_status(chat_pool):
    await _insert(chat_pool, 10, S_CURRENT, "회고 " + "가" * 600)
    await _insert(chat_pool, 11, S_CURRENT, "회고 짧은 메모")
    context = _context(fits=lambda result, _ratio: len(result.data["records"]) <= 1)
    data = await _call(_tool(chat_pool), context, action="search", query="회고")
    # 최신인 11만 남고, 줄이며 뺀 긴 원문 10의 발췌 표시는 남기지 않는다.
    assert _ids(data) == [11] and data["status"] == "ok"
    assert data["coverage"]["excerpted_message_ids"] == []
    assert not any("text_complete" in n for n in data["notices"])
    assert any("cursor에 next_cursor 값을 넣어" in n for n in data["notices"])


@pytest.mark.asyncio
async def test_input_limit_shrinks_records_without_losing_pages(chat_pool):
    for number in range(8):
        await _insert(chat_pool, 10 + number, S_CURRENT, f"회고 {number}")
    tool = _tool(chat_pool)
    context = _context(fits=lambda result, _ratio: len(result.data["records"]) <= 3)

    seen: list[int] = []
    data = await _call(tool, context, action="search", query="회고")
    assert len(data["records"]) == 2 and data["coverage"]["returned"] == 2
    assert any("입력 한도" in n for n in data["notices"])
    seen += _ids(data)
    while data["has_more"]:
        data = await _call(tool, context, action="search", query="회고", cursor=data["next_cursor"])
        seen += _ids(data)
    assert seen == list(range(17, 9, -1))

    blocked = _context(fits=lambda result, _ratio: False)
    with pytest.raises(ToolDispatchError) as error:
        await _call(tool, blocked, action="search", query="회고")
    assert error.value.code == "context_full"


class _FlakyRepository:
    def __init__(self, inner, failures: int) -> None:
        self._inner = inner
        self.failures = failures
        self.calls = 0

    async def latest_message_id(self, user_id):
        self.calls += 1
        if self.failures:
            self.failures -= 1
            raise ConnectionError("db down")
        return await self._inner.latest_message_id(user_id)

    def __getattr__(self, name):
        return getattr(self._inner, name)


@pytest.mark.asyncio
async def test_only_transient_db_errors_retry_once(chat_pool):
    flaky = _FlakyRepository(ConversationRepository(chat_pool), failures=1)
    data = await _call(
        ConversationLookupTool(flaky, retry_delay=0, list_max_rows=0), action="search", query="주문"
    )
    assert _ids(data) == [2, 1] and flaky.calls == 2

    down = _FlakyRepository(ConversationRepository(chat_pool), failures=5)
    with pytest.raises(ToolDispatchError) as error:
        await _call(ConversationLookupTool(down, retry_delay=0), action="search", query="주문")
    assert error.value.code == "lookup_failed" and down.calls == 2

    # 입력·권한 오류는 다시 시도하지 않는다.
    counted = _FlakyRepository(ConversationRepository(chat_pool), failures=0)
    with pytest.raises(ToolDispatchError):
        await _call(ConversationLookupTool(counted, retry_delay=0), action="read", message_id=7)
    assert counted.calls == 1


@pytest.mark.parametrize(
    "arguments",
    [
        {"action": "search", "query": "  "},
        {"action": "search", "query": " , ,"},
        {"action": "search", "query": "a", "scope": "activity"},
        {"action": "search", "query": "a", "activity_id": "200"},
        {"action": "search", "query": "a", "message_id": 1},
        {"action": "search", "query": "a", "limit": 21},
        {
            "action": "search",
            "query": "a",
            "from_at": "2026-12-02T00:00:00Z",
            "to_at": "2026-12-01T00:00:00Z",
        },
        {"action": "search", "query": "a", "from_at": "2026-12-01T00:00:00"},
        {"action": "read"},
        {"action": "read", "message_id": 1, "request_id": str(uuid4())},
        {"action": "read", "message_id": 1, "query": "a"},
        {"action": "read", "message_id": 1, "after_turns": 4},
        {"action": "read_turns", "message_id": 1},
    ],
)
def test_input_rejects_missing_or_mixed_fields(arguments):
    with pytest.raises(ValidationError):
        ConversationLookupInput(**arguments)


@pytest.mark.asyncio
async def test_registry_runs_tool_with_validated_input(chat_pool):
    registry = ToolRegistry({"conversation_lookup": _tool(chat_pool)})
    result = await registry.execute(
        "conversation_lookup", {"action": "search", "query": "주문 처리 시간"}, _context()
    )
    assert _ids(result.data) == [2, 1]


@pytest.mark.asyncio
async def test_complete_user_message_has_same_source_in_search_and_read(chat_pool):
    tool = _tool(chat_pool)
    search = await tool(
        ConversationLookupInput(action="search", query="주문 처리 시간"), _context()
    )
    found = next(x for x in search.data["records"] if x["message_id"] == 2)
    read = await tool(
        ConversationLookupInput(action="read", message_id=2, before_turns=0, after_turns=0),
        _context(),
    )
    user = next(x for x in read.data["records"] if x["role"] == "user")
    assert found["source_id"] == user["source_id"] == "message:2"
    assert search.sources[0] == read.sources[0]
    assert search.sources[0].text == found["text"]
    assert all(x["role"] == "user" or "source_id" not in x for x in read.data["records"])
    assert len(read.sources) == 1  # AI 응답은 경험 사실의 근거가 아니다.


@pytest.mark.asyncio
async def test_search_excerpt_is_not_misrepresented_as_complete_source(chat_pool):
    text = "앞" * 500 + "핵심성과" + "뒤" * 500
    await _insert(chat_pool, 50, S_OTHER, text)
    result = await _tool(chat_pool)(
        ConversationLookupInput(action="search", scope="all", query="핵심성과"), _context()
    )
    assert result.data["records"][0]["text_complete"] is False
    assert "source_id" not in result.data["records"][0]
    assert not result.sources


@pytest.mark.asyncio
async def test_read_chunks_have_exact_nonoverlapping_offsets_and_survive_pagination(chat_pool):
    text = "가" * 9000 + " 핵심 성과 키워드 " + "나" * 12000
    await _insert(chat_pool, 50, S_OTHER, text)
    tool = _tool(chat_pool)
    args = {"action": "read", "message_id": 50, "before_turns": 0, "after_turns": 0}
    sources = []
    while True:
        result = await tool(ConversationLookupInput(**args), _context())
        sources.extend(result.sources)
        for record, source in zip(result.data["records"], result.sources, strict=True):
            assert record["source_id"] == source.source_id
            start, end = source.location["start_offset"], source.location["end_offset"]
            assert source.text == text[start:end]
            assert source.location["text_length"] == len(text)
        if not result.data["has_more"]:
            break
        args["cursor"] = result.data["next_cursor"]
    assert "".join(x.text for x in sources) == text
    assert len({x.source_id for x in sources}) == len(sources)
    assert [x.location["start_offset"] for x in sources] == list(
        range(0, len(text), READ_PART_CHARS)
    )


@pytest.mark.asyncio
async def test_budget_reduction_registers_only_returned_user_sources(chat_pool):
    for number in range(8):
        await _insert(chat_pool, 10 + number, S_CURRENT, f"회고 {number}")
    context = _context(fits=lambda result, _ratio: len(result.data["records"]) <= 2)
    result = await _tool(chat_pool)(ConversationLookupInput(action="search", query="회고"), context)
    assert len(result.data["records"]) == 2
    assert {x.source_id for x in result.sources} == {r["source_id"] for r in result.data["records"]}
    assert len(result.sources) == 2


@pytest.mark.asyncio
async def test_unfinished_or_attachment_only_turn_does_not_become_evidence(chat_pool):
    await _insert(chat_pool, 40, S_CURRENT, "진행 중인 발언", status="running")
    result = await _tool(chat_pool)(
        ConversationLookupInput(action="read", message_id=40, before_turns=0, after_turns=0),
        _context(),
    )
    assert not result.sources and "source_id" not in result.data["records"][0]
    await _insert(chat_pool, 41, S_CURRENT, None, attachments=[{"filename": "파일.pdf"}])
    attached = await _tool(chat_pool)(
        ConversationLookupInput(action="read", message_id=41, before_turns=0, after_turns=0),
        _context(),
    )
    assert not attached.sources and "source_id" not in attached.data["records"][0]


@pytest.mark.asyncio
async def test_read_source_can_be_used_by_experience_organize_registry(chat_pool):
    from features.experience_agent.tools.contracts import ToolResult

    result = await _tool(chat_pool)(
        ConversationLookupInput(action="read", message_id=2, before_turns=0, after_turns=0),
        _context(),
    )

    async def organizer(arguments, context):
        return ToolResult(data={"accepted": list(arguments.source_refs)})

    registry = ToolRegistry({"experience_organize": organizer})
    accepted = await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": [result.sources[0].source_id]},
        replace(_context(), sources=result.sources),
    )
    assert accepted.data["accepted"] == ["message:2"]
    with pytest.raises(ToolDispatchError, match="원문"):
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": ["message:999"]},
            replace(_context(), sources=result.sources),
        )


@pytest.mark.asyncio
async def test_list_gives_everything_said_in_time_order(chat_pool):
    # 단어가 하나도 안 맞아도 모델이 뜻으로 고를 수 있게 모두 담는다. 현재 요청(4)은 뺀다.
    data = await _call(_list_tool(chat_pool), action="search", query="미팅")
    assert _said(data) == [("커머스 리뉴얼", [1, 2, 3])]
    assert data["message_count"] == 3 and data["has_more"] is False
    first, second, third = data["activities"][0]["messages"]
    assert first == {
        "message_id": 1,
        "at": "2026-12-01 10:00",
        "text": "반복 주문 확인 업무를 자동화했어",
    }
    assert second["attached_files"] == ["성과.pdf", "메모.txt"]
    assert third["turn_status"] == "failed"
    assert any("저장 성공을 뜻하지 않습니다" in n for n in data["notices"])
    # 과거 AI 응답은 사용자가 한 말로 섞이지 않는다.
    assert "대단해요" not in json.dumps(data, ensure_ascii=False)
    # 주제 없이 묻는 질문도 같은 목록으로 답한다.
    assert _said(await _call(_list_tool(chat_pool), action="search")) == _said(data)


@pytest.mark.asyncio
async def test_list_scopes_and_period_only_reach_owned_live_activities(chat_pool):
    tool = _list_tool(chat_pool)
    # 지금 활동을 앞에 두고, 다른 활동과 구분해 답하도록 안내한다.
    await _insert(chat_pool, 0, S_OTHER, "인턴 첫 이야기")
    data = await _call(tool, action="search", scope="all")
    assert _said(data) == [("커머스 리뉴얼", [1, 2, 3]), ("인턴", [0, 5])]
    assert [a["is_current_activity"] for a in data["activities"]] == [True, False]
    assert any("맨 앞의 is_current_activity" in n for n in data["notices"])
    current = await _call(tool, action="search")
    assert any("scope all" in n for n in current["notices"])
    other = await _call(tool, action="search", scope="activity", activity_id="201")
    assert _said(other) == [("인턴", [0, 5])]
    for hidden in ("202", "901", "999"):
        with pytest.raises(ToolDispatchError) as error:
            await _call(tool, action="search", scope="activity", activity_id=hidden)
        assert error.value.code == "target_not_found"
    period = await _call(
        tool, action="search", from_at=BASE + timedelta(hours=2), to_at=BASE + timedelta(hours=3)
    )
    assert _said(period) == [("커머스 리뉴얼", [2])]


@pytest.mark.asyncio
async def test_repeated_words_are_grouped_but_not_files_or_other_activities(chat_pool):
    file = {"attachment_id": FILE_ID, "filename": "가.pdf"}
    await _insert(chat_pool, 10, S_CURRENT, "이 문장 삭제해줘")
    await _insert(chat_pool, 11, S_CURRENT, "이 문장  삭제해줘")
    await _insert(chat_pool, 12, S_OTHER, "이 문장 삭제해줘")
    # 같은 말이라도 파일이 다르면 서로 다른 요청이다.
    await _insert(chat_pool, 13, S_CURRENT, "이 파일로 정리해줘", attachments=[file])
    await _insert(
        chat_pool, 14, S_CURRENT, "이 파일로 정리해줘", attachments=[{**file, "filename": "나.pdf"}]
    )
    data = await _call(_list_tool(chat_pool), action="search")
    assert _said(data) == [("커머스 리뉴얼", [1, 2, 3, 10, 13, 14])]
    other = await _call(_list_tool(chat_pool), action="search", scope="activity", activity_id="201")
    assert _said(other) == [("인턴", [5, 12])]
    repeated = data["activities"][0]["messages"][3]
    assert repeated["said_count"] == 2 and repeated["last_at"] == "2026-12-01 20:00"

    # 대화가 많아 검색으로 넘어가도 같은 기준으로 묶고 남은 수를 알려 준다.
    found = await _call(_tool(chat_pool), action="search", query="삭제해줘")
    assert _ids(found) == [11] and found["coverage"]["remaining"] == 0
    page = await _call(_tool(chat_pool, page_size=1), action="search", query="정리해줘")
    assert _ids(page) == [14] and page["coverage"]["remaining"] == 1
    assert any("1개 더 있습니다" in n for n in page["notices"])


@pytest.mark.asyncio
async def test_large_history_search_still_shows_what_was_said_first(chat_pool):
    tool = _tool(chat_pool, page_size=1)
    page = await _call(tool, action="search", query="배포")
    assert _ids(page) == [3]
    assert [m["message_id"] for m in page["first_messages"]] == [1, 2, 3]
    # 주제 없이 물으면 최신 발언부터 이어 읽는다.
    newest = await _call(tool, action="search")
    assert _ids(newest) == [3] and newest["coverage"]["remaining"] == 2
    after = await _call(tool, action="search", cursor=newest["next_cursor"])
    assert _ids(after) == [2] and "first_messages" not in after


@pytest.mark.asyncio
async def test_list_falls_back_to_search_when_it_does_not_fit(chat_pool):
    context = _context(fits=lambda result, _ratio: "activities" not in result.data)
    data = await _call(_list_tool(chat_pool), context, action="search", query="주문")
    assert "activities" not in data and _ids(data) == [2, 1]


@pytest.mark.asyncio
async def test_list_shows_long_text_around_topic_and_keeps_sources_exact(chat_pool):
    await _insert(chat_pool, 50, S_CURRENT, "가" * 900 + " 핵심 성과 " + "나" * 900)
    result = await _list_tool(chat_pool)(
        ConversationLookupInput(action="search", query="핵심성과"), _context()
    )
    long = result.data["activities"][0]["messages"][-1]
    assert long["text_complete"] is False and long["text_length"] == 1807
    assert "핵심 성과" in long["text"] and len(long["text"]) < 400
    # 일부만 보여 준 발언은 정리 근거로 등록하지 않고, 나머지는 read의 출처와 같다.
    assert [s.source_id for s in result.sources] == ["message:1", "message:2", "message:3"]
    read = await _tool(chat_pool)(
        ConversationLookupInput(action="read", message_id=2, before_turns=0, after_turns=0),
        _context(),
    )
    assert read.sources[0] == result.sources[1]


@pytest.mark.asyncio
async def test_guessed_message_returns_the_list_and_chosen_one_is_read(chat_pool):
    # 최근 대화에서 짐작한 번호를 읽고 "처음 한 말"로 답하지 않게 전체 목록을 준다.
    tool = _list_tool(chat_pool)
    listed = await tool(ConversationLookupInput(action="read", message_id=3), _context())
    assert "records" not in listed.data
    assert _said(listed.data) == [("커머스 리뉴얼", [1, 2, 3])]

    # 목록에서 고른 발언은 앞뒤 대화를 그대로 읽는다.
    chosen = replace(_context(), sources=listed.sources)
    data = await _call(tool, chosen, action="read", message_id=3, before_turns=0, after_turns=0)
    assert [r["role"] for r in data["records"]] == ["user", "assistant"]
    assert "guessed_target" not in data
    other = await _call(tool, action="read", message_id=5)
    assert [r["message_id"] for r in other["records"]] == [5]
    # 길어서 줄여 전달한 답변은 바로 원문을 읽을 수 있어야 한다.
    await _insert(chat_pool, 20, S_CURRENT, "요약해줘", ["가" * 2001])
    long = await _call(tool, action="read", message_id=20, before_turns=0)
    assert len(long["records"][-1]["ai_response"]) == 2001


@pytest.mark.asyncio
async def test_turn_with_only_a_file_is_listed_and_read(chat_pool):
    files = [{"attachment_id": 1, "filename": "이력서.pdf", "content_type": "application/pdf"}]
    await _insert(chat_pool, 21, S_CURRENT, None, ["파일을 받았어요."], attachments=files)
    # 원문이 없어 출처가 생기지 않아도 고른 턴을 읽는다.
    read = await _call(_list_tool(chat_pool), action="read", message_id=21, before_turns=0)
    assert read["records"][0]["attachments"][0]["filename"] == "이력서.pdf"
    # 목록이 넘쳐 검색으로 바뀌어도 빠지지 않고, 단어 검색에는 섞이지 않는다.
    assert 21 in _ids(await _call(_tool(chat_pool), action="search"))
    assert 21 not in _ids(await _call(_tool(chat_pool), action="search", query="주문"))
