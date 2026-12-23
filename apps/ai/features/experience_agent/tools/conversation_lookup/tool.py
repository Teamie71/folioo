"""프로그램 설명: 지난 대화에서 사용자가 한 말 찾기

사용자 발언의 원문과 출처(활동·메시지·요청·세션 ID·시각·첨부)를 돌려준다.
다른 활동의 AI 답변은 빼고, 현재 활동의 AI 답변은 흐름 확인용으로만 표시한다.
도구 안에서 모델을 부르지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 검색 결과가 없을 때 실제로 썼을 말·저장된 맵·첨부파일을 확인하도록 안내하고 최근 발언을 함께 제공, 단어로 거르지 않고 한 말 전체를 시간순 목록으로 돌려줘 모델이 뜻으로 고르게 변경(많을 때만 검색) [FO-256] |
| 2026.12.23 | 최진혁 | 파일만 올린 대화를 고르면 그대로 읽도록 수정 [FO-256] |
"""

import asyncio
import hashlib
import json
import re
import unicodedata
from datetime import UTC, datetime
from typing import Literal, Self
from uuid import UUID

import asyncpg
from pydantic import AwareDatetime, Field, JsonValue, model_validator

from features.experience_agent.agent.context import RECENT_TEXT_CHARS
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.storage.conversations import (
    ConversationRepository,
    ConversationSession,
)
from features.experience_agent.storage.models import MessageRow
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolInput,
    ToolResult,
)
from features.experience_agent.tools.conversation_lookup.listing import (
    LIST_MAX_ROWS,
    LIST_NOTICE,
    build_list,
    kst,
)

# 목록에 다 담지 못할 만큼 많을 때 한 번에 돌려주는 검색 결과 수.
SEARCH_PAGE_SIZE = 20
DEFAULT_TURNS = 1
MAX_TURNS = 3
MAX_QUERY_CHARS = 200
MAX_TERMS = 8
_SEPARATOR = re.compile(r"[\s,]+")
# 검색 결과는 이 길이까지 원문 그대로, 더 길면 일치 위치 주변만 담고 read로 전체를 읽게 한다.
SEARCH_FULL_TEXT_CHARS = 400
EXCERPT_CONTEXT_CHARS = 150
# 검색 결과가 없을 때 함께 보여 줄 최근 발언 수와 발언마다 담을 글자 수.
RECENT_ON_EMPTY = 10
RECENT_EXCERPT_CHARS = 150
# 대화가 많아 검색할 때 함께 보여 줄 처음 한 말의 수.
FIRST_MESSAGES = 3
# 구간 읽기에서 한 발언을 나누는 크기와 한 번에 담는 글자 수. 넘으면 cursor로 이어 읽는다.
READ_PART_CHARS = 3000
READ_PAGE_CHARS = 12000
KEEP_INPUT_RATIO = 0.3
RETRY_DELAY_SECONDS = 0.3
_SPACE = re.compile(r"\s+")
_CURSOR = re.compile(r"([0-9]{1,19})\.([0-9]{1,19}(?:_[0-9]{1,19})?)\.([0-9a-f]{16})")
_TRANSIENT_ERRORS = (
    asyncpg.PostgresConnectionError,
    asyncpg.InterfaceError,
    ConnectionError,
    OSError,
    TimeoutError,
)
AI_RESPONSE_NOTICE = (
    "ai_response는 과거 AI 응답입니다. 대화 흐름 이해에만 쓰고 경험 사실의 근거로 쓰지 마세요. "
    "사용자가 무엇을 말했는지 답할 때는 role user의 text만 인용하고, 질문만 했다면 질문했다고 답하세요."
)
CURRENT_ONLY_NOTICE = (
    "현재 활동에서 한 말만 담았습니다. 사용자가 다른 활동이나 모든 활동을 물었으면 "
    "답하기 전에 scope all로 한 번 더 찾으세요."
)
ALL_SCOPE_NOTICE = (
    "맨 앞의 is_current_activity가 true인 활동이 지금 활동입니다. 사용자가 다른 활동이라고 말하지 않았으면 "
    "지금 활동의 발언으로 답하고, 거기 없을 때만 다른 활동의 발언을 활동 이름과 함께 알려주세요."
)
NOT_IN_CHAT_NOTICE = (
    "채팅에서 한 말이 아니라 저장된 문장을 찾는 중이면 experience_lookup search로 찾으세요. "
    "첨부파일의 내용을 묻는 중이면 되묻지 말고 activity_files의 파일을 file_lookup read로 읽으세요."
)
EXCERPT_NOTICE = (
    "text_complete가 false인 기록은 일치 위치 주변만 담았습니다. "
    "전체 원문은 그 message_id를 read로 읽으세요."
)
PARTIAL_MATCH_NOTICE = (
    "모든 검색어가 들어간 발언은 없습니다. matched_terms는 맞은 검색어 수이며, "
    "일부 단어만 맞은 발언을 요청한 내용으로 단정하지 마세요."
)
FAILED_TURN_NOTICE = (
    "turn_status가 failed인 턴의 발언은 맵 저장 성공을 뜻하지 않습니다. "
    "과거 요청을 이번 편집의 승인으로 쓰지 마세요."
)


class ConversationLookupInput(ToolInput):
    """과거 사용자 발언 검색·구간 읽기. 사용자·현재 활동은 서버가 정한다."""

    action: Literal["search", "read"]
    query: str | None = Field(default=None, max_length=MAX_QUERY_CHARS)
    # current: 현재 활동(기본), activity: 지정 활동, all: 본인 전체 활동.
    scope: Literal["current", "activity", "all"] | None = None
    activity_id: BigintId | None = None
    from_at: AwareDatetime | None = None
    to_at: AwareDatetime | None = None
    # 목록은 모두 담고, 다 담지 못해 검색할 때도 한 번에 돌려주는 수는 서버가 정하므로 쓰지 않는다.
    limit: int | None = Field(default=None, ge=1, le=SEARCH_PAGE_SIZE)
    message_id: int | None = Field(default=None, ge=1, le=2**63 - 1)
    request_id: UUID | None = None
    before_turns: int | None = Field(default=None, ge=0, le=MAX_TURNS)
    after_turns: int | None = Field(default=None, ge=0, le=MAX_TURNS)
    cursor: str | None = None

    @model_validator(mode="after")
    def check_action_inputs(self) -> Self:
        """기능마다 필요한 값과 쓰지 않는 값을 구분해 잘못 섞인 입력을 알린다."""
        if self.action == "search":
            if self.query is not None and not _terms(self.query):
                raise ValueError("query에는 찾을 단어를 넣거나 query를 빼세요.")
            if self.scope == "activity" and self.activity_id is None:
                raise ValueError("scope가 activity이면 activity_id가 필요합니다.")
            if self.scope != "activity" and self.activity_id is not None:
                raise ValueError("activity_id는 scope가 activity일 때만 넣습니다.")
            if self.from_at and self.to_at and self.from_at >= self.to_at:
                raise ValueError("from_at은 to_at보다 앞서야 합니다.")
            unused = {
                "message_id": self.message_id,
                "request_id": self.request_id,
                "before_turns": self.before_turns,
                "after_turns": self.after_turns,
            }
        else:
            if (self.message_id is None) == (self.request_id is None):
                raise ValueError("구간 읽기에는 message_id와 request_id 중 하나만 넣습니다.")
            unused = {
                "query": self.query,
                "scope": self.scope,
                "activity_id": self.activity_id,
                "from_at": self.from_at,
                "to_at": self.to_at,
                "limit": self.limit,
            }
        names = [name for name, value in unused.items() if value is not None]
        if names:
            raise ValueError(f"{self.action}에서 쓰지 않는 항목입니다: {', '.join(names)}")
        return self


def _fold(value: str) -> str:
    return unicodedata.normalize("NFKC", value).lower()


def _terms(query: str) -> list[str]:
    """띄어쓰기·쉼표로 나눈 검색어. 원문은 공백을 빼고 비교한다."""
    terms = _SEPARATOR.split(_fold(query))
    return list(dict.fromkeys(term for term in terms if term))[:MAX_TERMS]


def _like_patterns(query: str) -> list[str]:
    """표현별 LIKE 패턴. 특수문자는 글자 그대로 찾는다."""
    patterns = []
    for term in _terms(query):
        escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        patterns.append(f"%{escaped}%")
    return patterns


def _clusters(text: str) -> list[tuple[int, int, str]]:
    """결합 문자·한글 중성/종성 자모를 앞 글자에 붙인 (시작, 끝, 글자 묶음) 목록."""
    clusters: list[tuple[int, int, str]] = []
    for index, char in enumerate(text):
        joins = (
            unicodedata.combining(char) > 0
            or "\u1160" <= char <= "\u11ff"
            or "\ud7b0" <= char <= "\ud7ff"
        )
        if clusters and joins:
            first, _, value = clusters[-1]
            clusters[-1] = (first, index + 1, value + char)
        else:
            clusters.append((index, index + 1, char))
    return clusters


def _excerpt(text: str, query: str) -> str:
    """처음 일치한 표현 주변 원문만 자른다. 공백 차이를 무시하고 위치를 원문 글자에 맞춘다.

    한글 자모·결합 문자는 앞 글자와 묶어 정규화해 DB 검색(문자열 전체 NFKC)과 결과를 맞춘다.
    """
    clusters = _clusters(text)
    folded: list[str] = []
    owner: list[int] = []
    for number, (_, _, cluster) in enumerate(clusters):
        for part in _fold(cluster):
            if not part.isspace():
                folded.append(part)
                owner.append(number)
    joined = "".join(folded)
    found = [(joined.find(term), term) for term in _terms(query) if term in joined]
    if not found:
        return text[: EXCERPT_CONTEXT_CHARS * 2]
    start, wanted = min(found)
    left = max(0, clusters[owner[start]][0] - EXCERPT_CONTEXT_CHARS)
    right = min(len(text), clusters[owner[start + len(wanted) - 1]][1] + EXCERPT_CONTEXT_CHARS)
    body = text[left:right].strip()
    return ("…" if left > 0 else "") + body + ("…" if right < len(text) else "")


def _attachments(message: MessageRow) -> list[JsonValue]:
    """첨부는 ID·원래 요청 ID·파일명·형식만 전달한다. 없는 값은 채우지 않는다."""
    items: list[JsonValue] = []
    for item in message.attachments:
        if not isinstance(item, dict) or not item.get("filename"):
            continue
        items.append(
            {
                "attachment_id": item.get("attachment_id"),
                "request_id": message.request_id,
                "filename": item["filename"],
                "content_type": item.get("content_type"),
            }
        )
    return items


def _source(
    message: MessageRow, session: ConversationSession, current_activity_id: str
) -> dict[str, JsonValue]:
    return {
        "message_id": message.id,
        "request_id": message.request_id,
        "session_id": str(session.session_id),
        "activity_id": session.activity_id,
        "activity_name": session.activity_name,
        # 전체 검색 결과에서 지금 활동의 발언을 다른 활동으로 안내하지 않게 표시한다.
        "is_current_activity": session.activity_id == current_activity_id,
        "created_at": message.created_at.isoformat(),
        "turn_status": message.status,
    }


def _cursor_key(user_id: int, activity_id: str, arguments: ConversationLookupInput, anchor: int):
    """cursor를 사용자·현재 활동·기능·조건·조회 기준점에 묶는다."""
    condition = arguments.model_dump(mode="json", exclude={"cursor"})
    raw = json.dumps([user_id, activity_id, anchor, condition], sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


class ConversationLookupTool:
    """에이전트의 conversation_lookup 호출을 검색·구간 읽기에 연결한다."""

    def __init__(
        self,
        repository: ConversationRepository,
        *,
        retry_delay: float = RETRY_DELAY_SECONDS,
        list_max_rows: int = LIST_MAX_ROWS,
        page_size: int = SEARCH_PAGE_SIZE,
    ) -> None:
        self._repository = repository
        self._list_max_rows = list_max_rows
        self._page_size = page_size
        self._retry_delay = retry_delay

    async def __call__(
        self, arguments: ConversationLookupInput, context: ToolExecutionContext
    ) -> ToolResult:
        for attempt in range(2):
            try:
                return await self._run(arguments, context)
            except _TRANSIENT_ERRORS:
                # 입력·권한 오류는 ToolDispatchError로 나가므로 일시적인 DB 장애만 다시 시도한다.
                if attempt == 0:
                    await asyncio.sleep(self._retry_delay)
                    continue
                raise ToolDispatchError(
                    "lookup_failed", "대화를 잠시 읽지 못했습니다. 잠시 후 다시 시도할 수 있습니다."
                ) from None
        raise AssertionError("unreachable")

    async def _run(
        self, arguments: ConversationLookupInput, context: ToolExecutionContext
    ) -> ToolResult:
        user_id = int(context.request.user_id)
        activity_id = str(context.request.activity_id)
        anchor, position = await self._position(arguments, user_id, activity_id)
        if arguments.action == "search":
            if not position and (listed := await self._list(arguments, context, anchor)):
                return listed
            data = await self._search(arguments, context, anchor, position)
            return self._fit(data, arguments, context, user_id, activity_id, anchor)
        data = await self._read(arguments, context, anchor, position)
        if data.pop("guessed_target") and not position:
            # 이미 보고 있는 최근 대화를 또 주면 그것을 "처음 한 말"로 답하므로 전체 목록을 준다.
            whole = ConversationLookupInput(action="search")
            if listed := await self._list(whole, context, anchor):
                return listed
        return self._fit(data, arguments, context, user_id, activity_id, anchor)

    async def _position(
        self, arguments: ConversationLookupInput, user_id: int, activity_id: str
    ) -> tuple[int, str]:
        """cursor가 없으면 지금을 조회 기준점으로 잡고, 있으면 같은 조건의 기준점·위치를 꺼낸다."""
        if not arguments.cursor:
            return await self._repository.latest_message_id(user_id), ""
        match = _CURSOR.fullmatch(arguments.cursor.strip())
        if not match:
            raise ToolDispatchError(
                "invalid_cursor", "cursor에는 직전 결과의 next_cursor 값을 그대로 넣어주세요."
            )
        anchor, position, key = int(match.group(1)), match.group(2), match.group(3)
        if key != _cursor_key(user_id, activity_id, arguments, anchor):
            raise ToolDispatchError(
                "invalid_cursor",
                "cursor는 같은 조건의 직전 조회에서만 쓸 수 있습니다. 조건을 바꿨다면 cursor 없이 조회하세요.",
            )
        return anchor, position

    async def _scope_sessions(
        self, arguments: ConversationLookupInput, context: ToolExecutionContext
    ) -> tuple[str, str | None, dict[UUID, ConversationSession]]:
        """조회 범위에서 볼 수 있는 대화방을 찾는다."""
        scope = arguments.scope or "current"
        target = {
            "current": str(context.request.activity_id),
            "activity": arguments.activity_id,
            "all": None,
        }[scope]
        user_id = int(context.request.user_id)
        sessions = await self._repository.sessions(user_id, int(target) if target else None)
        if scope == "activity" and not sessions:
            raise ToolDispatchError(
                "target_not_found",
                f"활동 {arguments.activity_id}의 대화를 찾을 수 없거나 접근할 수 없습니다. "
                "활동 ID를 확인하거나 scope all로 찾으세요.",
            )
        return scope, target, sessions

    async def _list(
        self, arguments: ConversationLookupInput, context: ToolExecutionContext, anchor: int
    ) -> ToolResult | None:
        """범위 안에서 사용자가 한 말을 모두 담는다. 입력에 다 담지 못하면 None으로 검색에 넘긴다."""
        scope, target, sessions = await self._scope_sessions(arguments, context)
        rows = await self._repository.messages(
            user_id=int(context.request.user_id),
            session_ids=list(sessions),
            exclude_request_id=context.request.request_id,
            anchor_id=anchor,
            from_at=arguments.from_at,
            to_at=arguments.to_at,
            limit=self._list_max_rows + 1,
        )
        if len(rows) > self._list_max_rows:
            return None
        built = build_list(
            rows,
            sessions,
            str(context.request.activity_id),
            lambda text: _excerpt(text, arguments.query or ""),
        )
        if built is None:
            return None
        activities, sources, count = built
        notices: list[JsonValue] = [LIST_NOTICE]
        if scope == "current":
            notices.append(CURRENT_ONLY_NOTICE)
        if scope == "all":
            notices.append(ALL_SCOPE_NOTICE)
        if any(len(message.user_message or "") > SEARCH_FULL_TEXT_CHARS for _, message in rows):
            notices.append(EXCERPT_NOTICE)
        if any(message.status == "failed" for _, message in rows):
            notices.append(FAILED_TURN_NOTICE)
        notices.append(NOT_IN_CHAT_NOTICE)
        result = ToolResult(
            data={
                "status": "ok",
                "action": "search",
                "query_scope": {
                    "scope": scope,
                    "activity_id": target,
                    "searched_activities": len(sessions),
                    "from_at": arguments.from_at.isoformat() if arguments.from_at else None,
                    "to_at": arguments.to_at.isoformat() if arguments.to_at else None,
                },
                "now_kst": kst(datetime.now(UTC)),
                "activities": activities,
                "message_count": count,
                "has_more": False,
                "notices": notices,
            },
            sources=tuple(sources),
            sources_in_message=False,
        )
        if context.fits is not None and not context.fits(result, KEEP_INPUT_RATIO):
            return None
        return result

    async def _search(
        self,
        arguments: ConversationLookupInput,
        context: ToolExecutionContext,
        anchor: int,
        position: str,
    ) -> dict[str, JsonValue]:
        user_id = int(context.request.user_id)
        after = tuple(int(part) for part in position.split("_")) if position else None
        if after is not None and len(after) != 2:
            raise ToolDispatchError("invalid_cursor", "cursor 위치가 검색 결과와 맞지 않습니다.")
        scope, target, sessions = await self._scope_sessions(arguments, context)
        limit = self._page_size
        rows, total = await self._repository.search(
            user_id=user_id,
            session_ids=list(sessions),
            patterns=_like_patterns(arguments.query) if arguments.query else ["%"],
            exclude_request_id=context.request.request_id,
            anchor_id=anchor,
            after=after,  # type: ignore[arg-type]
            from_at=arguments.from_at,
            to_at=arguments.to_at,
            limit=limit + 1,
        )
        has_more = len(rows) > limit
        rows = rows[:limit]
        records: list[JsonValue] = []
        excerpted: list[JsonValue] = []
        for session_id, message, score in rows:
            text = message.user_message or ""
            complete = len(text) <= SEARCH_FULL_TEXT_CHARS
            if not complete:
                excerpted.append(message.id)
            records.append(
                {
                    **_source(message, sessions[session_id], str(context.request.activity_id)),
                    "role": "user",
                    "text": text if complete else _excerpt(text, arguments.query or ""),
                    "text_complete": complete,
                    "text_length": len(text),
                    "matched_terms": score,
                    "attachments": _attachments(message),
                }
            )
        notices: list[str] = []
        recent: list[JsonValue] = []
        first: list[JsonValue] = []
        if not position and scope != "all":
            # 최신순 검색에서는 뒤로 밀리는 처음 한 말을 함께 준다.
            opening = await self._repository.messages(
                user_id=user_id,
                session_ids=list(sessions),
                exclude_request_id=context.request.request_id,
                anchor_id=anchor,
                from_at=arguments.from_at,
                to_at=arguments.to_at,
                limit=FIRST_MESSAGES,
            )
            first = [
                {
                    "message_id": message.id,
                    "at": kst(message.created_at),
                    "text": (message.user_message or "")[:RECENT_EXCERPT_CHARS],
                }
                for _, message in opening
            ]
        if not records:
            if not position:
                recent = await self._recent_messages(arguments, context, anchor, sessions)
            if recent:
                notices.append(
                    "recent_messages는 같은 범위의 최근 발언입니다. 글자는 달라도 뜻이 맞는 발언이 있으면 "
                    "그 내용으로 답하고, 없으면 찾지 못했다고 답하세요."
                )
            notices.append(
                "검색 결과가 없습니다. 사용자 원문에 글자가 그대로 있는 발언만 찾습니다(띄어쓰기 무시). "
                "사용자가 썼을 다른 짧은 단어로 한 번 더 찾으세요. "
                '예: "팀 인원" → "팀 명 인원 멤버", "성과 수치" → "줄었 늘었 %". '
                + NOT_IN_CHAT_NOTICE
            )
        terms = _terms(arguments.query or "")
        # 맞은 수 순서라 첫 페이지 맨 앞이 일부만 맞으면 전체에도 모두 맞는 발언이 없다.
        if not position and rows and len(terms) > 1 and rows[0][2] < len(terms):
            notices.append(PARTIAL_MATCH_NOTICE)
        if excerpted:
            notices.append(EXCERPT_NOTICE)
        if any(isinstance(r, dict) and r.get("turn_status") == "failed" for r in records):
            notices.append(FAILED_TURN_NOTICE)
        return {
            "status": "partial" if excerpted else "ok",
            "action": "search",
            "query_scope": {
                "query": arguments.query,
                "terms": list(terms),
                "order": "맞은 검색어 수가 많은 발언부터, 같으면 최신 발언부터",
                "scope": scope,
                "activity_id": target,
                "searched_activities": len(sessions),
                "from_at": arguments.from_at.isoformat() if arguments.from_at else None,
                "to_at": arguments.to_at.isoformat() if arguments.to_at else None,
                "anchor_message_id": anchor,
            },
            "records": records,
            **({"first_messages": first} if first else {}),
            **({"recent_messages": recent} if recent else {}),
            "has_more": has_more,
            "next_position": f"{rows[-1][2]}_{rows[-1][1].id}" if has_more and rows else None,
            "coverage": {
                "returned": len(records),
                "remaining": total - len(records),
                "excerpted_message_ids": excerpted,
                "current_request_excluded": True,
            },
            "notices": notices,
        }

    async def _recent_messages(
        self,
        arguments: ConversationLookupInput,
        context: ToolExecutionContext,
        anchor: int,
        sessions: dict[UUID, ConversationSession],
    ) -> list[JsonValue]:
        """검색어가 원문과 달라 못 찾았을 때 뜻으로 고를 수 있게 같은 범위의 최근 발언을 짧게 돌려준다."""
        rows, _ = await self._repository.search(
            user_id=int(context.request.user_id),
            session_ids=list(sessions),
            patterns=["%"],
            exclude_request_id=context.request.request_id,
            anchor_id=anchor,
            after=None,
            from_at=arguments.from_at,
            to_at=arguments.to_at,
            limit=RECENT_ON_EMPTY,
        )
        items: list[JsonValue] = []
        for session_id, message, _ in rows:
            text = message.user_message or ""
            items.append(
                {
                    "message_id": message.id,
                    "activity_name": sessions[session_id].activity_name,
                    "text": text[:RECENT_EXCERPT_CHARS],
                    "text_complete": len(text) <= RECENT_EXCERPT_CHARS,
                }
            )
        return items

    async def _read(
        self,
        arguments: ConversationLookupInput,
        context: ToolExecutionContext,
        anchor: int,
        position: str,
    ) -> dict[str, JsonValue]:
        if "_" in position:
            raise ToolDispatchError(
                "invalid_cursor", "cursor 위치가 구간 읽기 결과와 맞지 않습니다."
            )
        offset = int(position or 0)
        user_id = int(context.request.user_id)
        found = await self._repository.find(
            user_id=user_id, message_id=arguments.message_id, request_id=arguments.request_id
        )
        sessions = await self._repository.sessions(user_id)
        if found is None or found[0] not in sessions or found[1].id > anchor:
            # 다른 사용자·삭제된 활동의 대화는 없는 대화와 같게 다뤄 존재 여부를 드러내지 않는다.
            raise ToolDispatchError(
                "target_not_found",
                "대화를 찾을 수 없거나 접근할 수 없습니다. message_id를 짐작하지 말고 "
                "search로 한 말 목록을 먼저 보세요.",
            )
        session_id, target = found
        if target.request_id == str(context.request.request_id):
            raise ToolDispatchError(
                "invalid_target",
                "현재 요청은 이미 Context에 있습니다. 과거 대화의 message_id를 넣으세요.",
            )
        session = sessions[session_id]
        before = DEFAULT_TURNS if arguments.before_turns is None else arguments.before_turns
        after = DEFAULT_TURNS if arguments.after_turns is None else arguments.after_turns
        earlier, later = await self._repository.around(
            user_id=user_id,
            session_id=session_id,
            target_id=target.id,
            before=before,
            after=after,
            exclude_request_id=context.request.request_id,
            anchor_id=anchor,
        )
        current = session.activity_id == str(context.request.activity_id)
        parts: list[dict[str, JsonValue]] = []
        for message in (*earlier, target, *later):
            base = {
                **_source(message, session, str(context.request.activity_id)),
                "is_target": message.id == target.id,
            }
            texts: list[tuple[dict[str, JsonValue], str]] = []
            if message.user_message:
                texts.append(
                    ({"role": "user", "attachments": _attachments(message)}, message.user_message)
                )
            elif message.attachments:
                texts.append(({"role": "user", "attachments": _attachments(message)}, ""))
            if current:
                # 현재 활동은 한 턴의 여러 AI 응답 순서를 유지한다. 다른 활동은 응답을 넣지 않는다.
                for index, response in enumerate(message.ai_responses):
                    if isinstance(response, str):
                        texts.append(({"role": "assistant", "response_index": index}, response))
            for extra, text in texts:
                chunks = [
                    text[start : start + READ_PART_CHARS]
                    for start in range(0, len(text), READ_PART_CHARS)
                ] or [""]
                # AI 응답은 사용자 발언과 다른 항목 이름에 담아 사용자 말로 옮기지 않게 한다.
                field = "text" if extra["role"] == "user" else "ai_response"
                for number, chunk in enumerate(chunks, start=1):
                    part = {**base, **extra, field: chunk}
                    if len(chunks) > 1:
                        part["part"] = {"index": number, "total": len(chunks)}
                        if extra["role"] == "user":
                            part["text_length"] = len(text)
                    if number > 1:
                        part.pop("attachments", None)
                    parts.append(part)
        if offset > len(parts):
            raise ToolDispatchError("invalid_cursor", "cursor 위치가 결과 범위를 벗어났습니다.")
        page: list[JsonValue] = []
        size = 0
        for part in parts[offset:]:
            length = len(str(part.get("text") or part.get("ai_response") or ""))
            if page and size + length > READ_PAGE_CHARS:
                break
            page.append(part)
            size += length
        end = offset + len(page)
        has_more = end < len(parts)
        notices: list[str] = []
        if current and any(isinstance(p, dict) and p["role"] == "assistant" for p in page):
            notices.append(AI_RESPONSE_NOTICE)
        if not current:
            notices.append("다른 활동의 대화라 AI 응답은 포함하지 않았습니다.")
        if any(isinstance(p, dict) and p.get("turn_status") == "failed" for p in page):
            notices.append(FAILED_TURN_NOTICE)
        return {
            "status": "partial" if has_more else "ok",
            "action": "read",
            "query_scope": {
                "message_id": target.id,
                "request_id": target.request_id,
                "activity_id": session.activity_id,
                "before_turns": before,
                "after_turns": after,
                "anchor_message_id": anchor,
            },
            # 목록에서 고르지 않고 최근 대화에서 짐작한 번호인지. 줄여서 전달한 긴 턴은 원문을 읽게 둔다.
            # 파일만 올린 턴은 원문 출처가 없어 목록에서 골랐는지 알 수 없으므로 그대로 읽는다.
            "guessed_target": current
            and bool((target.user_message or "").strip())
            and f"message:{target.id}" not in {source.source_id for source in context.sources}
            and len(target.user_message or "") <= SEARCH_FULL_TEXT_CHARS
            and len("\n\n".join(map(str, target.ai_responses))) <= RECENT_TEXT_CHARS,
            "records": page,
            "has_more": has_more,
            "next_position": end if has_more else None,
            "coverage": {
                "turns_before": len(earlier),
                "turns_after": len(later),
                "parts": {"from": offset + 1 if page else 0, "to": end, "total": len(parts)},
                "ai_responses": "included" if current else "excluded_other_activity",
                "current_request_excluded": True,
            },
            "notices": notices,
        }

    def _fit(
        self,
        data: dict[str, JsonValue],
        arguments: ConversationLookupInput,
        context: ToolExecutionContext,
        user_id: int,
        activity_id: str,
        anchor: int,
    ) -> ToolResult:
        """next_position을 cursor로 바꾸고, 입력 한도를 넘으면 기록 수를 줄여 이어 읽게 한다."""
        key = _cursor_key(user_id, activity_id, arguments, anchor)
        records = list(data["records"]) if isinstance(data["records"], list) else []
        full = len(records)
        position = data.pop("next_position")

        def build(count: int) -> ToolResult:
            kept = [dict(item) if isinstance(item, dict) else item for item in records[:count]]
            sources: list[SourceEvidence] = []
            for record in kept:
                if not isinstance(record, dict) or record.get("role") != "user":
                    continue
                text = record.get("text")
                # 일부만 표시한 검색 발췌와 아직 끝나지 않은 턴은 원문 출처로 등록하지 않는다.
                if (
                    not isinstance(text, str)
                    or not text.strip()
                    or record.get("text_complete") is False
                    or record.get("turn_status") not in ("completed", "failed")
                ):
                    continue
                message_id = record["message_id"]
                source_id = f"message:{message_id}"
                location: dict[str, JsonValue] = {
                    "message_id": message_id,
                    "request_id": record["request_id"],
                    "activity_id": record["activity_id"],
                }
                part = record.get("part")
                if isinstance(part, dict):
                    start = (int(part["index"]) - 1) * READ_PART_CHARS
                    end = start + len(text)
                    source_id += f":{start}-{end}"
                    location.update(
                        start_offset=start, end_offset=end, text_length=record["text_length"]
                    )
                record["source_id"] = source_id
                sources.append(
                    SourceEvidence(
                        source_id=source_id, kind="message", text=text, location=location
                    )
                )
            more = bool(data["has_more"]) or count < full
            next_at: str | None = None
            if count < full:
                cut = kept[-1] if kept else None
                if arguments.action == "search" and isinstance(cut, dict):
                    next_at = f"{cut['matched_terms']}_{cut['message_id']}"
                elif arguments.action == "read":
                    parts = data["coverage"]["parts"]  # type: ignore[index]
                    next_at = str(int(parts["from"]) - 1 + count)  # type: ignore[index]
            elif more:
                next_at = str(position)
            # 줄인 기록에 없는 내용의 안내·발췌 표시는 남기지 않는다.
            dicts = [item for item in kept if isinstance(item, dict)]
            excerpted = [r["message_id"] for r in dicts if r.get("text_complete") is False]
            present = {
                EXCERPT_NOTICE: bool(excerpted),
                FAILED_TURN_NOTICE: any(r.get("turn_status") == "failed" for r in dicts),
                AI_RESPONSE_NOTICE: any(r.get("role") == "assistant" for r in dicts),
            }
            notices = [n for n in data["notices"] if present.get(n, True)]  # type: ignore[union-attr]
            if arguments.action == "search" and more:
                notices.append(
                    f"조건에 맞는 발언이 {data['coverage']['remaining'] + full - count}개 더 있습니다. "  # type: ignore[index, operator, call-overload]
                    "찾는 내용이 없으면 되묻지 말고 이어 읽으세요."
                )
            if count < full:
                notices.append(
                    f"입력 한도 때문에 {full}개 중 {count}개만 담았습니다. "
                    "같은 입력의 cursor에 next_cursor 값을 넣어 이어 읽으세요."
                )
            status = data["status"]
            coverage = dict(data["coverage"])  # type: ignore[arg-type]
            if arguments.action == "read":
                status = "partial" if more else status
                parts = dict(coverage["parts"])  # type: ignore[arg-type]
                parts["to"] = int(parts["from"]) - 1 + count if kept else parts["to"]  # type: ignore[arg-type]
                coverage["parts"] = parts
            else:
                coverage["returned"] = count
                coverage["remaining"] += full - count
                coverage["excerpted_message_ids"] = excerpted  # type: ignore[assignment]
                status = "partial" if excerpted else "ok"
            return ToolResult(
                data={
                    **data,
                    "coverage": coverage,
                    "status": status,
                    "records": kept,
                    "has_more": more,
                    "next_cursor": f"{anchor}.{next_at}.{key}" if more and next_at else None,
                    "notices": notices,
                },
                sources=tuple(sources),
            )

        count = full
        result = build(count)
        while count > 1 and context.fits is not None and not context.fits(result, KEEP_INPUT_RATIO):
            count //= 2
            result = build(count)
        if context.fits is not None and not context.fits(result, KEEP_INPUT_RATIO):
            raise ToolDispatchError(
                "context_full",
                "이번 요청에서 더 읽을 입력 여유가 없습니다. 확인한 내용으로 답하거나 범위를 좁혀 다시 요청하세요.",
            )
        return result


def build_conversation_lookup(pool: asyncpg.Pool) -> ConversationLookupTool:
    """AI DB의 대화와 메인 서버 맵의 활동 소속을 읽기 전용으로 조회한다."""
    return ConversationLookupTool(ConversationRepository(pool))


__all__ = [
    "ConversationLookupInput",
    "ConversationLookupTool",
    "build_conversation_lookup",
]
