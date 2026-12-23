"""프로그램 설명: 저장된 경험맵에서 활동과 블록 찾아 읽기

1. 입력 형식·소유권·입력 간 관계를 검사한다.
2. 사용자 맵 전체를 같은 시점에 읽는다(map_lookup).
3. 검색하거나 범위를 골라 트리 순서대로 돌려준다.
4. 결과가 많으면 cursor로 이어 읽게 한다.

맵을 바꾸거나 모델을 부르지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 검색 결과가 없을 때 전체 범위와 첨부파일을 확인하고, 여러 활동에서 찾으면 활동 이름별로 답하도록 안내 추가, 검색 결과가 짧으면 문장 전체 제공, 기호·조사가 다르거나 단어가 떨어져 있어도 검색, 바꿔 달라는 부분을 찾으면 편집 입력 안내, 없는 ID만 보고 문장이 없다고 답하지 않도록 안내 [FO-256] |
| 2026.12.23 | 최진혁 | 활동 이름에는 문장 수정 방법을 안내하지 않도록 수정 [FO-256] |
"""

import asyncio
import hashlib
import json
import re
import unicodedata
from typing import Literal, Self

import asyncpg
from pydantic import Field, JsonValue, model_validator

from features.experience_agent.errors import MapNotInitializedError
from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.integrations.map.map_lookup import (
    ACTIVITY_KIND,
    LookupBlock,
    MapLookupRepository,
    MapView,
)
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolInput,
    ToolResult,
)
from features.experience_agent.tools.spoken_change import spoken_change

# 검색은 발췌라 짧고, 읽기는 "전부" 요청을 한 번에 받도록 기본값을 크게 둔다.
# 입력 한도를 넘으면 반환 개수를 줄이고 나머지는 cursor로 이어 읽게 한다.
SEARCH_DEFAULT_LIMIT = 30
READ_DEFAULT_LIMIT = 100
MAX_LIMIT = 100
# 그룹 ID를 활동 칸에 넣었을 때 안내할 그룹 안 활동 수.
HINT_ACTIVITY_COUNT = 10
MAX_QUERY_CHARS = 200
MAX_NAME_CHARS = 100
# 활동은 2단계라 그보다 얕게 읽으면 구조가 보이지 않는다. 구조만 읽어도 카테고리까지는 보여준다.
MIN_READ_DEPTH = 3
# 검색 결과 일치 구절의 앞뒤 글자 수.
SNIPPET_CONTEXT_CHARS = 60
# 한 번에 돌려줄 검색 결과의 글자 수가 이 이하면 조각 대신 문장 전체를 준다.
FULL_TEXT_CHARS = 6000
# 입력 한도를 확인할 때 이후 도구 호출·답변을 위해 비워 둘 비율.
KEEP_INPUT_RATIO = 0.3
RETRY_DELAY_SECONDS = 0.3
# 못 찾았을 때 알려 줄 카테고리 이름의 최대 개수.
HINT_CATEGORY_COUNT = 20
_SPACE = re.compile(r"\s+")
# 편집 지시가 아니라 지워도 되는지 의견을 묻는 말.
_OPINION = re.compile(r"(?:삭제해|지워|빼|없애)도\s*(?:될|되|돼|괜찮)")
# '수상·장학'과 '수상-장학'처럼 구분용으로만 쓰는 기호. '3-4'처럼 숫자 사이에 있으면 뜻이 있어 남긴다.
_MARKS = r"[\s·\u119e・•‧∙\-_‐‑‒–—―/,;:|~()\[\]{}<>'\"‘’“”「」『』]+"
_MARK = re.compile(rf"(?<!\d){_MARKS}|{_MARKS}(?!\d)")
_WORD_BREAK = re.compile(_MARKS + r"|[.?!]+(?=\s|$)")
_CURSOR = re.compile(r"([0-9]{1,19})\.([0-9]{1,9})\.([0-9a-f]{16})")
# 연결 끊김·시간 초과처럼 다시 시도하면 성공할 수 있는 DB 오류.
_TRANSIENT_ERRORS = (
    asyncpg.PostgresConnectionError,
    asyncpg.InterfaceError,
    ConnectionError,
    OSError,
    TimeoutError,
)


class ExperienceLookupInput(ToolInput):
    """현재 저장된 경험을 검색하거나 활동·블록을 읽는다."""

    action: Literal["search", "read_activity", "read_block"]
    query: str | None = Field(default=None, max_length=MAX_QUERY_CHARS)
    group_id: BigintId | None = None
    activity_id: BigintId | None = None
    # 사용자가 그룹·활동을 이름으로 말하면 ID 대신 이름을 넣고 도구가 ID로 바꾼다.
    group_name: str | None = Field(default=None, min_length=1, max_length=MAX_NAME_CHARS)
    activity_name: str | None = Field(default=None, min_length=1, max_length=MAX_NAME_CHARS)
    category_id: BigintId | None = None
    block_id: BigintId | None = None
    detail: Literal["snippet", "content"] = "snippet"
    max_depth: int | None = Field(default=None, ge=2, le=5)
    include_children: bool = False
    limit: int | None = Field(default=None, ge=1, le=MAX_LIMIT)
    cursor: str | None = None

    @model_validator(mode="after")
    def check_action_inputs(self) -> Self:
        """기능마다 필요한 값과 쓰지 않는 값을 구분해 잘못 섞인 입력을 알린다."""
        for field, name in (("group_name", self.group_name), ("activity_name", self.activity_name)):
            # 공백만 넣으면 모든 이름에 포함돼 엉뚱한 대상이 골라지므로 막는다.
            if name is not None and not name.strip():
                raise ValueError(f"{field}에는 이름을 넣어야 합니다.")
        if self.group_id is not None and self.group_name is not None:
            raise ValueError("group_id와 group_name 중 하나만 넣습니다.")
        if self.activity_id is not None and self.activity_name is not None:
            raise ValueError("activity_id와 activity_name 중 하나만 넣습니다.")
        if self.action == "search":
            if not (self.query and self.query.strip()):
                raise ValueError("검색에는 query가 필요합니다.")
            unused = {"category_id": self.category_id, "block_id": self.block_id}
            unused |= {"max_depth": self.max_depth}
            if self.include_children:
                unused["include_children"] = True
        elif self.action == "read_activity":
            if self.activity_id is None and self.activity_name is None:
                raise ValueError("활동 읽기에는 activity_id나 activity_name이 필요합니다.")
            unused = {
                "query": self.query,
                "group_id": self.group_id,
                "group_name": self.group_name,
                "block_id": self.block_id,
            }
            if self.include_children:
                unused["include_children"] = True
        else:
            if self.block_id is None:
                raise ValueError("블록 읽기에는 block_id가 필요합니다.")
            unused = {
                "query": self.query,
                "group_id": self.group_id,
                "group_name": self.group_name,
                "activity_id": self.activity_id,
                "activity_name": self.activity_name,
                "category_id": self.category_id,
                "max_depth": self.max_depth,
            }
        names = [name for name, value in unused.items() if value is not None]
        if names:
            raise ValueError(f"{self.action}에서 쓰지 않는 항목입니다: {', '.join(names)}")
        if self.action != "search" and self.detail != "snippet":
            raise ValueError("detail은 search에서만 씁니다.")
        return self

    @property
    def page_size(self) -> int:
        if self.limit is not None:
            return self.limit
        return SEARCH_DEFAULT_LIMIT if self.action == "search" else READ_DEFAULT_LIMIT


def _normalize(value: str) -> str:
    """대소문자·전각·연속 공백 차이로 검색이 빠지지 않게 맞춘다."""
    return _SPACE.sub(" ", unicodedata.normalize("NFKC", value).casefold()).strip()


def _compact(value: str) -> str:
    """띄어쓰기만 다른 표현('캡 스톤'·'캡스톤')도 찾도록 공백을 모두 뺀다."""
    return _SPACE.sub("", value)


def _matches(label: str | None, query: str) -> bool:
    if not label:
        return False
    text = _normalize(label)
    return query in text or _compact(query) in _compact(text)


def _words(query: str) -> list[str]:
    """단어별로 찾을 두 글자 이상의 말을 중복 없이 고른다."""
    return list(dict.fromkeys(word for word in _WORD_BREAK.split(query) if len(word) > 1))


def _word_score(word: str, text: str) -> float:
    """단어가 그대로 있으면 1점, '공유했어'·'공유'처럼 조사·어미만 다르면 0.5점을 준다."""
    if word in text:
        return 1
    # 영문·숫자는 앞부분만 같아도 다른 말일 수 있어 그대로 있을 때만 인정한다.
    stem = word[: max(2, (len(word) + 1) // 2)]
    return 0.5 if len(word) > 2 and not re.search(r"[a-z0-9]", word) and stem in text else 0


def _similar(blocks: list[LookupBlock], query: str) -> list[LookupBlock]:
    """그대로 맞는 블록이 없을 때 기호를 무시하고, 그래도 없으면 단어 절반 넘게 맞는 것을 찾는다."""
    wanted = _MARK.sub("", query)
    if len(wanted) > 1:
        found = [b for b in blocks if b.label and wanted in _MARK.sub("", _normalize(b.label))]
        if found:
            return found
    words = _words(query)
    if len(words) < 2:
        return []
    scored = []
    for block in blocks:
        text = _normalize(block.label or "")
        scores = [_word_score(word, text) for word in words]
        if sum(score > 0 for score in scores) * 2 > len(words):
            scored.append((sum(scores), block))
    # 점수가 같으면 트리 순서를 지켜 이어 읽어도 순서가 바뀌지 않는다.
    return [block for _, block in sorted(scored, key=lambda item: -item[0])]


def _snippet(content: str, query: str) -> str:
    """원문에서 일치 구절 주변만 잘라 반환한다. 문장을 고치거나 덧붙이지 않는다."""
    for part in (query, *_words(query)):
        text = _cut(content, part, drop_spaces=False) or _cut(
            content, _compact(part), drop_spaces=True
        )
        if text:
            return text
    end = SNIPPET_CONTEXT_CHARS * 2
    return content[:end] + ("…" if len(content) > end else "")


def _cut(content: str, query: str, *, drop_spaces: bool) -> str | None:
    # 정규화로 길이가 바뀌는 글자가 있으면 위치가 어긋나므로 글자별로 원문 위치를 따라간다.
    folded: list[str] = []
    origin: list[int] = []
    previous_space = False
    for index, char in enumerate(content):
        for part in unicodedata.normalize("NFKC", char).casefold():
            if part.isspace():
                if drop_spaces or previous_space or not folded:
                    continue
                part, previous_space = " ", True
            else:
                previous_space = False
            folded.append(part)
            origin.append(index)
    start = "".join(folded).find(query)
    if start < 0:
        return None
    end = start + len(query) - 1
    left = max(0, origin[start] - SNIPPET_CONTEXT_CHARS)
    right = min(len(content), origin[end] + 1 + SNIPPET_CONTEXT_CHARS)
    text = content[left:right].strip()
    return ("…" if left > 0 else "") + text + ("…" if right < len(content) else "")


def _kind_hint(block: LookupBlock, view: MapView) -> str:
    """ID를 잘못된 항목에 넣었을 때 실제 종류·맞는 입력 항목과 바로 쓸 수 있는 ID를 알려준다."""
    if block.level == 1:
        activities = [child for child in view.children_of(block) if child.kind == ACTIVITY_KIND]
        listed = ", ".join(
            f"{child.block_id}({child.label or '이름 없음'})"
            for child in activities[:HINT_ACTIVITY_COUNT]
        )
        more = (
            f" 외 {len(activities) - HINT_ACTIVITY_COUNT}개"
            if len(activities) > HINT_ACTIVITY_COUNT
            else ""
        )
        inside = (
            f" 이 그룹의 활동 ID: {listed}{more}."
            if activities
            else " 이 그룹에는 활동이 없습니다."
        )
        return (
            "그룹입니다. 그룹 안에서 찾으려면 search의 group_id에 넣고, "
            f"활동을 읽으려면 아래 활동 ID를 read_activity의 activity_id에 넣으세요.{inside}"
        )
    if block.kind == ACTIVITY_KIND:
        return (
            "활동입니다. 활동 안에서 찾으려면 search의 activity_id, "
            "활동 전체를 읽으려면 read_activity의 activity_id에 넣으세요. "
            f"이 활동이 속한 그룹 ID는 {block.parent_id}입니다."
        )
    if block.level == 3:
        return "카테고리입니다. read_activity의 category_id나 read_block의 block_id에 넣으세요."
    return "블록입니다. read_block의 block_id에 넣으세요."


def _named(blocks: list[LookupBlock], name: str) -> list[LookupBlock]:
    """띄어쓰기·대소문자를 무시하고 이름이 같은 것을 먼저, 없으면 이름을 포함한 것을 고른다."""
    wanted = _compact(_normalize(name))
    exact = [block for block in blocks if _compact(_normalize(block.label or "")) == wanted]
    return exact or [block for block in blocks if wanted in _compact(_normalize(block.label or ""))]


def _find_by_name(view: MapView, name: str, label: str, field: str, matches) -> LookupBlock:
    """이름에 맞는 그룹·활동 하나를 찾는다. 없거나 여럿이면 후보를 ID와 함께 알린다."""
    candidates = [block for block in view.ordered() if matches(block) and block.label]
    found = _named(candidates, name)
    if len(found) == 1:
        return found[0]

    def listed(blocks: list[LookupBlock]) -> str:
        shown = ", ".join(
            f"{block.block_id}({block.label})" for block in blocks[:HINT_ACTIVITY_COUNT]
        )
        extra = len(blocks) - HINT_ACTIVITY_COUNT
        return shown + (f" 외 {extra}개" if extra > 0 else "")

    if found:
        raise ToolDispatchError(
            "ambiguous_target",
            f"{field}_name에 맞는 {label}이 여럿입니다: {listed(found)}. "
            f"요청에 맞는 것을 골라 {field}_id에 넣거나, 분명하지 않으면 사용자에게 확인하세요.",
        )
    # 활동 이름을 group_name에 넣는 식의 실수면 실제로 맞는 쪽을 알려준다.
    other_field, other_label = ("activity", "활동") if field == "group" else ("group", "그룹")
    others = _named(
        [
            block
            for block in view.ordered()
            if block.label
            and (block.kind == ACTIVITY_KIND if other_field == "activity" else block.level == 1)
        ],
        name,
    )
    if others:
        raise ToolDispatchError(
            "invalid_target",
            f"{field}_name에 맞는 {label}은 없지만 같은 이름의 {other_label}이 있습니다: "
            f"{listed(others)}. {other_field}_name이나 {other_field}_id에 넣어 다시 호출하세요.",
        )
    raise ToolDispatchError(
        "target_not_found",
        f"{field}_name에 맞는 {label}이 없습니다. 있는 {label}: {listed(candidates) or '없음'}. "
        f"맞는 것이 있으면 {field}_id에 넣고, 없으면 범위 없이 검색하세요.",
    )


def _cursor_key(user_id: int, arguments: ExperienceLookupInput, map_version: int) -> str:
    """cursor를 사용자·기능·조회 조건·맵 버전에 묶는다. 한 값이라도 다르면 쓸 수 없다."""
    condition = arguments.model_dump(exclude={"cursor", "limit"})
    raw = json.dumps([user_id, map_version, condition], sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def _encode_cursor(user_id: int, arguments: ExperienceLookupInput, view: MapView, offset: int):
    key = _cursor_key(user_id, arguments, view.map_version)
    return f"{view.map_version}.{offset}.{key}"


def _decode_cursor(cursor: str, user_id: int, arguments: ExperienceLookupInput, view: MapView):
    match = _CURSOR.fullmatch(cursor.strip())
    if not match:
        raise ToolDispatchError(
            "invalid_cursor", "cursor에는 직전 결과의 next_cursor 값을 그대로 넣어주세요."
        )
    version, offset, key = int(match.group(1)), int(match.group(2)), match.group(3)
    if version != view.map_version:
        raise ToolDispatchError(
            "map_changed",
            "이어 읽는 동안 경험 맵이 바뀌었습니다. cursor 없이 처음부터 다시 조회하세요.",
        )
    if key != _cursor_key(user_id, arguments, view.map_version):
        raise ToolDispatchError(
            "invalid_cursor",
            "cursor는 같은 조건의 직전 조회에서만 쓸 수 있습니다. 조건을 바꿨다면 cursor 없이 조회하세요.",
        )
    return offset


class ExperienceLookupTool:
    """에이전트의 experience_lookup 호출을 검색·활동 읽기·블록 읽기에 연결한다."""

    def __init__(
        self, repository: MapLookupRepository, *, retry_delay: float = RETRY_DELAY_SECONDS
    ) -> None:
        self._repository = repository
        self._retry_delay = retry_delay

    async def __call__(
        self, arguments: ExperienceLookupInput, context: ToolExecutionContext
    ) -> ToolResult:
        user_id = int(context.request.user_id)
        view = await self._read_map(user_id)
        offset = (
            _decode_cursor(arguments.cursor, user_id, arguments, view) if arguments.cursor else 0
        )
        # cursor는 입력 그대로(이름 포함)에 묶고, 조회에는 이름을 바꾼 ID를 쓴다.
        resolved, named = self._resolve_names(arguments, view)
        if arguments.action == "search":
            items, scope, notices = self._search(resolved, view, context.request.activity_id)
            notices.extend(self._change_notice(items, view, context))
            if items and _OPINION.search(context.request.user_message or ""):
                notices.append(
                    "사용자는 지워도 되는지 의견을 물었습니다. 한 일·역할·수치가 담긴 문장이면 '남기는 걸 추천해요', "
                    "다른 문장과 겹치거나 내용이 없으면 '지워도 괜찮아요' 중 하나만 먼저 말하고, 그에 맞는 이유를 "
                    "한 가지 답하세요. 이유를 사용자에게 되묻지 않습니다."
                )
        elif arguments.action == "read_activity":
            items, scope, notices = self._read_activity(resolved, view)
        else:
            items, scope, notices = self._read_block(resolved, view)
        scope = {**scope, **named}
        if offset > len(items):
            raise ToolDispatchError("invalid_cursor", "cursor 위치가 결과 범위를 벗어났습니다.")

        def output(count: int) -> ToolResult:
            return self._output(arguments, view, user_id, items, offset, count, scope, notices)

        count = min(arguments.page_size, len(items) - offset)
        result = output(count)
        # 입력 한도에 들어가지 않으면 반환 개수를 줄이고 나머지는 이어 읽게 한다.
        while count > 1 and context.fits is not None and not context.fits(result, KEEP_INPUT_RATIO):
            count //= 2
            result = output(count)
        if context.fits is not None and not context.fits(result, KEEP_INPUT_RATIO):
            raise ToolDispatchError(
                "context_full",
                "이번 요청에서 더 읽을 입력 여유가 없습니다. 확인한 내용으로 답하거나 범위를 좁혀 다시 요청하세요.",
            )
        return result

    @staticmethod
    def _change_notice(
        items: list[LookupBlock], view: MapView, context: ToolExecutionContext
    ) -> list[str]:
        """바꿔 달라는 부분이 현재 활동의 한 문장에만 있으면 바꿀 입력을 그대로 알려준다."""
        message = context.request.user_message or ""
        found = [
            (block, change)
            for block in items
            if block.content
            and block.is_text_editable
            and view.activity_of(block) == context.request.activity_id
            and (change := spoken_change(message, block.content))
        ]
        if len(found) != 1:
            return []
        block, (old_text, new_text, _) = found[0]
        if block.kind != "CONTENT":
            # 활동 이름은 update로 바꿀 수 없다.
            return []
        return [
            f"사용자의 요청은 현재 활동의 block_id {block.block_id}에서 '{old_text}'를 '{new_text}'로 바꾸는 "
            "것입니다. 편집은 현재 활동만 되므로 다른 활동의 문장인지, 바꿔도 되는지 묻지 말고 block_edit을 "
            f'호출하세요: action=update, target_id={block.block_id}, old_text="{old_text}", '
            f'content="{new_text}"'
        ]

    async def _read_map(self, user_id: int) -> MapView:
        """일시적인 DB 장애만 한 번 더 시도한다. 입력·권한 문제는 다시 시도하지 않는다."""
        for attempt in range(2):
            try:
                return await self._repository.read_map(user_id)
            except MapNotInitializedError:
                raise ToolDispatchError(
                    "map_not_found", "아직 경험 맵이 없습니다. 조회할 활동이 없습니다."
                ) from None
            except _TRANSIENT_ERRORS:
                if attempt == 0:
                    await asyncio.sleep(self._retry_delay)
                    continue
                raise ToolDispatchError(
                    "lookup_failed",
                    "경험 맵을 잠시 읽지 못했습니다. 잠시 후 다시 시도할 수 있습니다.",
                ) from None
        raise AssertionError("unreachable")

    @staticmethod
    def _target(view: MapView, block_id: str, name: str) -> LookupBlock:
        block = view.blocks.get(block_id)
        if block is None:
            # 다른 사용자의 블록과 없는 블록을 구분하면 다른 사용자 ID의 존재가 드러나므로 함께 처리한다.
            raise ToolDispatchError(
                "target_not_found",
                f"{name} {block_id}를 찾을 수 없거나 접근할 수 없습니다. 검색으로 ID를 다시 확인하세요. "
                "이력이나 지난 대화의 ID는 이미 지워진 것일 수 있습니다. 같은 문장이 다른 ID로 있을 수 있으니 "
                "search로 문장을 찾아보기 전에는 맵에 없다고 답하지 마세요.",
            )
        return block

    def _resolve_names(
        self, arguments: ExperienceLookupInput, view: MapView
    ) -> tuple[ExperienceLookupInput, dict[str, JsonValue]]:
        """그룹·활동 이름을 사용자 맵 안의 ID 하나로 바꾼다. 없거나 여럿이면 후보를 알린다."""
        update: dict[str, str] = {}
        named: dict[str, JsonValue] = {}
        for field, label in (("group", "그룹"), ("activity", "활동")):
            name = getattr(arguments, f"{field}_name")
            if name is None:
                continue
            group_id = update.get("group_id") or arguments.group_id

            def matches(block: LookupBlock, field: str = field, group_id=group_id) -> bool:
                if field == "group":
                    return block.level == 1
                # 그룹을 함께 말했으면 같은 이름의 활동이 다른 그룹에 있어도 그 그룹 안에서 고른다.
                return block.kind == ACTIVITY_KIND and group_id in (None, block.parent_id)

            block = _find_by_name(view, name, label, field, matches)
            update[f"{field}_id"] = block.block_id
            named[f"{field}_name"] = name
            named[f"{field}_id"] = block.block_id
        if not update:
            return arguments, named
        return arguments.model_copy(
            update={**update, "group_name": None, "activity_name": None}
        ), named

    def _activity(self, view: MapView, activity_id: str) -> LookupBlock:
        block = self._target(view, activity_id, "활동")
        if block.kind != "EXPERIENCE":
            raise ToolDispatchError(
                "invalid_target",
                f"activity_id {activity_id}는 활동이 아니라 {_kind_hint(block, view)}",
            )
        return block

    def _search(self, arguments: ExperienceLookupInput, view: MapView, current_activity_id: str):
        query = _normalize(arguments.query or "")
        scope: dict[str, JsonValue] = {"query": arguments.query, "detail": arguments.detail}
        roots: list[LookupBlock] | None = None
        if arguments.group_id is not None:
            group = self._target(view, arguments.group_id, "그룹")
            if group.level != 1:
                raise ToolDispatchError(
                    "invalid_target",
                    f"group_id {arguments.group_id}는 그룹이 아니라 {_kind_hint(group, view)}",
                )
            roots = [group]
            scope["group_id"] = arguments.group_id
        if arguments.activity_id is not None:
            activity = self._activity(view, arguments.activity_id)
            if roots is not None and activity.parent_id != roots[0].block_id:
                raise ToolDispatchError(
                    "invalid_relation",
                    f"활동 {arguments.activity_id}는 그룹 {arguments.group_id}에 속하지 않습니다.",
                )
            roots = [activity]
            scope["activity_id"] = arguments.activity_id
        candidates = view.subtree(roots) if roots is not None else view.ordered()
        # 기본 카테고리처럼 내용이 비어 있는 블록은 화면 이름으로 찾는다.
        items = [block for block in candidates if _matches(block.label, query)]
        notices: list[str] = []
        if not items and (items := _similar(candidates, query)):
            notices.append(
                "글자가 그대로 맞는 곳이 없어 기호·조사가 다르거나 단어가 떨어져 있는 비슷한 결과를 맞는 순서로 "
                "담았습니다. 사용자가 말한 대상이 하나로 분명하면 되묻지 말고 그 블록으로 답하거나 편집하고, "
                "뜻이 다르면 저장된 내용에서 찾지 못했다고 답하세요."
            )
        if not items:
            notices.append(
                "검색 결과가 없습니다. 글자가 같거나 단어가 절반 넘게 맞는 블록이 없습니다. "
                "답하기 전에 비슷한 뜻의 다른 표현·더 짧은 핵심어로 한 번 더 찾고, "
                "그래도 없으면 '저장된 내용에서 찾지 못했다'고 답하세요. "
                "사용자가 채팅에서 말한 내용을 찾는 중이면 conversation_lookup으로 찾으세요. "
                "첨부파일의 내용을 묻는 중이면 되묻지 말고 activity_files의 파일을 file_lookup read로 읽으세요."
            )
            if roots is not None:
                notices.append(
                    "지정한 범위에서만 찾았습니다. 사용자가 범위를 말하지 않았으면 "
                    "activity_id·group_id 없이 전체에서 다시 찾으세요."
                )
            activity = view.blocks.get(arguments.activity_id or current_activity_id)
            names = [child.label for child in view.children_of(activity)] if activity else []
            if listed := [name for name in names if name][:HINT_CATEGORY_COUNT]:
                notices.append(
                    f"활동 '{activity.label}'의 카테고리: {', '.join(listed)}. "
                    "카테고리를 찾는 중이면 정확한 이름을 알려 달라고 하지 말고 이 중 비슷한 것을 제시하세요."
                )
        found = [key for key in dict.fromkeys(map(view.activity_of, items)) if key is not None]
        if len(found) > 1:
            names = [view.blocks[key].label or "이름 없음" for key in found]
            notices.append(
                f"여러 활동에서 찾았습니다({', '.join(names)}). "
                "찾은 내용은 활동 이름별로 나눠 답하세요. 요청한 대상이 분명하지 않으면 후보를 비교하거나 사용자에게 확인하세요."
            )
        return items, scope, notices

    def _read_activity(self, arguments: ExperienceLookupInput, view: MapView):
        activity = self._activity(view, arguments.activity_id or "")
        scope: dict[str, JsonValue] = {"activity_id": activity.block_id}
        root = activity
        if arguments.category_id is not None:
            category = self._target(view, arguments.category_id, "카테고리")
            if category.level != 3:
                raise ToolDispatchError(
                    "invalid_target",
                    f"category_id {arguments.category_id}는 카테고리가 아니라 {_kind_hint(category, view)}",
                )
            if category.parent_id != activity.block_id:
                raise ToolDispatchError(
                    "invalid_relation",
                    f"카테고리 {arguments.category_id}는 활동 {activity.block_id}에 속하지 않습니다.",
                )
            root = category
            scope["category_id"] = category.block_id
        items = view.subtree([root])
        if arguments.category_id is not None:
            # 카테고리만 읽어도 어느 활동인지 알 수 있게 활동 블록을 앞에 둔다.
            items = [activity, *items]
        notices: list[str] = []
        if arguments.max_depth is not None:
            depth = max(arguments.max_depth, MIN_READ_DEPTH)
            cut = [block for block in items if block.level > depth]
            items = [block for block in items if block.level <= depth]
            scope["max_depth"] = depth
            hidden = sum(1 for block in cut if block.content)
            if hidden:
                # 구조만 읽은 결과를 내용이 없는 것으로 오해하지 않게 한다.
                notices.append(
                    f"max_depth {depth}보다 깊은 블록 {len(cut)}개(내용 있는 블록 "
                    f"{hidden}개)는 이 결과에 없습니다. 내용이 비어 있다는 뜻이 아닙니다. 내용이 필요하면 "
                    "max_depth 없이 read_activity를 하거나 해당 block_id를 read_block"
                    "(include_children true)으로 읽으세요. 읽지 않은 내용을 지어내지 마세요."
                )
        return items, scope, notices

    def _read_block(self, arguments: ExperienceLookupInput, view: MapView):
        block = self._target(view, arguments.block_id or "", "블록")
        scope: dict[str, JsonValue] = {
            "block_id": block.block_id,
            "include_children": arguments.include_children,
        }
        items = view.subtree([block]) if arguments.include_children else [block]
        return items, scope, []

    @staticmethod
    def _output(
        arguments: ExperienceLookupInput,
        view: MapView,
        user_id: int,
        items: list[LookupBlock],
        offset: int,
        count: int,
        scope: dict[str, JsonValue],
        notices: list[str],
    ) -> ToolResult:
        page = items[offset : offset + count]
        end = offset + len(page)
        has_more = end < len(items)
        # 잘린 조각을 전체 문장으로 보고 인용·수정하면 내용이 빠지므로 짧으면 전체를 준다.
        cut = (
            arguments.action == "search"
            and arguments.detail == "snippet"
            and sum(len(block.content or "") for block in page) > FULL_TEXT_CHARS
        )
        if cut:
            notices = [
                *notices,
                "snippet은 앞뒤가 잘린 조각입니다. 문장을 인용하거나 수정하려면 "
                "먼저 그 block_id를 read_block으로 읽으세요.",
            ]
        records: list[JsonValue] = []
        for block in page:
            record: dict[str, JsonValue] = {
                "block_id": block.block_id,
                "parent_id": block.parent_id,
                "level": block.level,
                "type": block.type,
                "position": block.position,
                "activity_id": view.activity_of(block),
                "path": view.path_of(block),
                "editable": block.is_text_editable,
                "deletable": block.is_deletable,
            }
            if cut:
                record["snippet"] = _snippet(block.label or "", _normalize(arguments.query or ""))
            else:
                # 비어 있는 블록은 내용을 지어내지 않고 null로 둔다.
                record["content"] = block.content
            children = view.children_of(block)
            if children:
                # 하위 블록이 있는지 알려 검색·단일 읽기 뒤 더 읽을지 판단하게 한다.
                record["children"] = {
                    "count": len(children),
                    "with_content": sum(1 for child in children if child.content),
                }
            if block.content is None and block.label is not None:
                # 기본 카테고리·미분류 그룹은 내용 대신 화면 이름을 따로 알려준다.
                record["name"] = block.label
            records.append(record)
        activity_ids = {view.activity_of(block) for block in page} - {None}
        activity_versions: dict[str, JsonValue] = {
            activity_id: view.activity_versions[activity_id]
            for activity_id in sorted(activity_ids, key=int)
            if activity_id in view.activity_versions
        }
        if arguments.action == "search" or (
            arguments.action == "read_block" and not arguments.include_children
        ):
            if any(child.content for block in page for child in view.children_of(block)):
                notices = [
                    *notices,
                    "children.with_content가 있는 결과는 하위 블록에 내용이 더 있습니다. "
                    "자세한 내용은 그 block_id를 read_block(include_children true)으로 읽으세요.",
                ]
        data: dict[str, JsonValue] = {
            "status": "ok",
            "action": arguments.action,
            "map_version": view.map_version,
            "activity_versions": activity_versions,
            "query_scope": scope,
            "returned": {"from": offset + 1 if page else 0, "to": end, "total": len(items)},
            "records": records,
            "has_more": has_more,
            "next_cursor": _encode_cursor(user_id, arguments, view, end) if has_more else None,
            "notices": [
                *notices,
                *(
                    [
                        f"전체 {len(items)}개 중 {offset + 1}~{end}번째만 담았습니다. "
                        f"남은 {len(items) - end}개는 next_cursor로 같은 조건에서 이어 읽으세요. "
                        "일부만 보고 전체를 본 것처럼 답하지 마세요."
                    ]
                    if has_more
                    else []
                ),
            ],
        }
        return ToolResult(data=data)


def build_experience_lookup(pool: asyncpg.Pool) -> ExperienceLookupTool:
    """메인 서버 맵 테이블을 읽기 전용으로 조회한다."""
    return ExperienceLookupTool(MapLookupRepository(pool))
