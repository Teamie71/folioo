"""프로그램 설명: 추출한 첨부파일 원문 읽기·검색

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 나눠 읽기·이어 읽기·범위 읽기·검색어 검색과 출처·읽은 범위 반환, 근거용 추출 ID·원문 문맥, 기본 3,000자·호출별 읽기 양 지정·integrations/files 패키지로 이동, 검색 발췌 최대 길이, 상태·원문 한 시점 읽기, 이어 읽기 위치 뒤 공백 처리, 발췌에 일치 전체가 들어간 검색어만 표시·잘린 일치 표시, 실패 위치 안내 문구 공통 접두어 [FO-248] |
| 2026.12.21 | 최진혁 | 파일 준비 실패·성공을 실행별 실패 목록에 기록 [FO-252] |
"""

import re
import unicodedata
from dataclasses import dataclass, replace
from uuid import UUID

from features.experience_agent.integrations.files.catalog import FileAccessError
from features.experience_agent.integrations.files.failures import record_file_result
from features.experience_agent.integrations.files.flow import (
    FileExtractionFlow,
    FileSourceError,
    PreparedFile,
)
from features.experience_agent.storage.file_extraction import (
    FailedUnit,
    FileExtractionRepository,
    StoredUnit,
)

# 한 번에 돌려주는 원문 양. 보통 3~5쪽이다.
READ_CHARS = 3_000
SEARCH_LIMIT = 10
CONTEXT_CHARS = 150
MAX_EXCERPT_CHARS = 1_000
MAX_TERMS = 10
MAX_TERM_CHARS = 100

_LABELS = {"original_page": "원본 {}쪽", "converted_page": "변환본 {}쪽", "segment": "구간 {}"}
_RANGES = {
    "original_page": ("원본 {}쪽", "쪽"),
    "converted_page": ("변환본 {}쪽", "쪽"),
    "segment": ("구간 {}", "구간"),
}
_SPACE = re.compile(r"\s+")

_UNREADABLE = "파일 내용을 읽지 못했습니다. 사용자에게 파일을 다시 첨부하거나 내용을 직접 입력해 달라고 안내하세요."
_IN_PROGRESS = (
    "다른 요청에서 이 파일을 추출하고 있습니다. 반복 호출하지 말고 "
    "사용자에게 잠시 뒤 다시 요청해 달라고 안내하세요."
)
MORE_NOTICE = "아직 읽지 않은 내용이 있습니다. 전체를 확인하려면 next_cursor로 이어 읽으세요."
_NO_HIT = (
    "검색 결과가 없습니다. 파일에 내용이 없다고 단정하지 말고 다른 검색어를 쓰거나 원문을 읽으세요."
)


def location_label(location_type: str, unit_no: int) -> str:
    """출처 표시. 변환본은 DOCX·PPTX를 PDF로 바꾼 기준 쪽 번호다."""
    return _LABELS.get(location_type, "구간 {}").format(unit_no)


def range_label(location_type: str, first: int, last: int, total: int) -> str:
    """예: 원본 1~3쪽 (전체 12쪽), 구간 2 (전체 5구간)."""
    form, unit = _RANGES.get(location_type, _RANGES["segment"])
    span = str(first) if first == last else f"{first}~{last}"
    return f"{form.format(span)} (전체 {total}{unit})"


@dataclass(frozen=True)
class Position:
    """읽기 위치. offset은 그 구간 원문의 글자 위치다."""

    unit_no: int
    offset: int = 0


@dataclass(frozen=True)
class Passage:
    unit_no: int
    location: str
    text: str
    start_offset: int
    end_offset: int
    unit_complete: bool


@dataclass(frozen=True)
class SearchHit:
    unit_no: int
    location: str
    snippet: str
    terms: tuple[str, ...]
    start_offset: int
    end_offset: int
    # 근거로 쓸 원문 그대로의 문맥. snippet은 공백을 줄이고 생략 표시를 붙인 표시용이다.
    text: str = ""
    # 발췌 길이 상한 때문에 일치한 글자 일부가 잘렸으면 True. 잘린 일치의 검색어는 terms에 넣지 않는다.
    match_cut: bool = False


@dataclass(frozen=True)
class FileInfo:
    attachment_id: UUID
    filename: str | None
    total_units: int | None
    location_type: str | None
    # 같은 추출 결과의 같은 위치는 항상 같은 원문이므로 근거 식별값에 쓴다.
    extraction_id: UUID | None = None


@dataclass(frozen=True)
class ReadResult:
    status: str
    file: FileInfo
    passages: tuple[Passage, ...] = ()
    read_range: str | None = None
    next_position: Position | None = None
    failed_units: tuple[FailedUnit, ...] = ()
    error_code: str | None = None
    retryable: bool = False
    notices: tuple[str, ...] = ()


@dataclass(frozen=True)
class SearchResult:
    status: str
    file: FileInfo
    hits: tuple[SearchHit, ...] = ()
    total_matches: int = 0
    matched_terms: tuple[str, ...] = ()
    unmatched_terms: tuple[str, ...] = ()
    failed_units: tuple[FailedUnit, ...] = ()
    error_code: str | None = None
    retryable: bool = False
    notices: tuple[str, ...] = ()


@dataclass(frozen=True)
class _Unavailable:
    status: str
    file: FileInfo
    error_code: str | None
    retryable: bool
    notices: tuple[str, ...]
    failed_units: tuple[FailedUnit, ...] = ()


FAILED_NOTICE_PREFIX = "추출에 실패해 내용이 없는 위치가 있습니다: "


def _failed_notice(failed: tuple[FailedUnit, ...]) -> tuple[str, ...]:
    if not failed:
        return ()
    places = ", ".join(location_label(f.location_type, f.unit_no) for f in failed)
    return (f"{FAILED_NOTICE_PREFIX}{places}.",)


def _cut(text: str, room: int) -> int:
    """구간이 한도보다 길 때 줄·띄어쓰기 경계에서 자를 위치."""
    if len(text) <= room:
        return len(text)
    floor = room // 2
    for mark in ("\n", " "):
        at = text.rfind(mark, floor, room)
        if at > 0:
            return at + 1
    return room


def _compact(text: str) -> tuple[str, list[int]]:
    """공백을 빼고 대소문자·전각 차이를 없앤 글자열과 원문 위치 대응표."""
    chars: list[str] = []
    index: list[int] = []
    for i, ch in enumerate(text):
        if ch.isspace():
            continue
        for c in unicodedata.normalize("NFKC", ch).casefold():
            if not c.isspace():
                chars.append(c)
                index.append(i)
    return "".join(chars), index


def normalize_terms(terms: list[str]) -> list[str]:
    """빈 검색어·중복을 빼고 개수·길이를 제한한다."""
    seen: set[str] = set()
    result: list[str] = []
    for term in terms:
        term = _SPACE.sub(" ", term).strip()
        key = _compact(term)[0]
        if not key or key in seen:
            continue
        if len(term) > MAX_TERM_CHARS:
            raise ValueError("term_too_long")
        seen.add(key)
        result.append(term)
    if not result:
        raise ValueError("empty_query")
    if len(result) > MAX_TERMS:
        raise ValueError("too_many_terms")
    return result


class FileReader:
    """에이전트에게 원문·출처·읽은 범위를 돌려준다. 원문을 로그에 남기지 않는다."""

    def __init__(
        self,
        *,
        flow: FileExtractionFlow,
        repository: FileExtractionRepository,
        read_chars: int = READ_CHARS,
    ) -> None:
        self._flow = flow
        self._repository = repository
        self._read_chars = read_chars

    @property
    def read_chars(self) -> int:
        """읽을 양을 따로 정하지 않았을 때 한 번에 돌려주는 글자 수."""
        return self._read_chars

    async def is_in_progress(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
    ) -> bool:
        """다른 요청이 이 파일을 추출 중인지 부수 효과 없이 확인한다."""
        try:
            return await self._flow.is_extraction_in_progress(
                user_id=user_id,
                activity_id=activity_id,
                attachment_id=attachment_id,
                request_id=request_id,
            )
        except FileAccessError:
            return False

    async def read_extracted_file(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
        start: Position | None = None,
        max_chars: int | None = None,
    ) -> ReadResult:
        """처음 또는 이어 읽을 위치부터 파일 끝까지 한도만큼 읽는다."""
        return await self._read(
            user_id,
            activity_id,
            attachment_id,
            request_id,
            start or Position(1),
            None,
            max_chars,
        )

    async def read_extracted_range(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
        start_unit: int,
        end_unit: int | None = None,
        start_offset: int = 0,
        max_chars: int | None = None,
    ) -> ReadResult:
        """지정한 쪽·구간 범위만 한도만큼 읽는다. end_unit이 없으면 한 구간만 읽는다."""
        return await self._read(
            user_id,
            activity_id,
            attachment_id,
            request_id,
            Position(start_unit, start_offset),
            start_unit if end_unit is None else end_unit,
            max_chars,
        )

    async def search_document_segments(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
        terms: list[str],
        limit: int = SEARCH_LIMIT,
    ) -> SearchResult:
        """검색어가 나온 위치와 주변 문맥을 많이 일치한 순서로 돌려준다."""
        try:
            terms = normalize_terms(terms)
        except ValueError as error:
            return SearchResult(
                "failed",
                FileInfo(attachment_id, None, None, None),
                error_code=str(error),
                notices=(
                    f"검색어는 공백이 아닌 단어로 {MAX_TERMS}개까지, "
                    f"각 {MAX_TERM_CHARS}자 이내로 입력하세요.",
                ),
            )
        prepared = await self._prepare(user_id, activity_id, attachment_id, request_id)
        if isinstance(prepared, _Unavailable):
            return SearchResult(
                prepared.status,
                prepared.file,
                failed_units=prepared.failed_units,
                error_code=prepared.error_code,
                retryable=prepared.retryable,
                notices=prepared.notices,
            )
        info = self._info(prepared)
        snapshot = await self._repository.read_snapshot(
            user_id=user_id, extraction_id=prepared.extraction_id
        )
        if snapshot.status == "in_progress":
            return SearchResult("in_progress", info, retryable=True, notices=(_IN_PROGRESS,))
        if snapshot.status == "failed":
            return SearchResult(
                "failed",
                info,
                failed_units=snapshot.failed_units,
                error_code=snapshot.error_code,
                notices=(_UNREADABLE,),
            )
        if not snapshot.has_text:
            record_file_result(attachment_id, failed=True)
            return SearchResult(
                "failed",
                info,
                failed_units=snapshot.failed_units,
                error_code="no_readable_content",
                notices=(_UNREADABLE,),
            )
        record_file_result(attachment_id, failed=False)
        info = replace(info, total_units=snapshot.unit_count)
        failed = snapshot.failed_units
        units = snapshot.units
        if units:
            info = replace(info, location_type=units[0].location_type)
        keys = [(term, _compact(term)[0]) for term in terms]
        clusters: list[tuple[StoredUnit, int, int, list[tuple[int, int, str]], int]] = []
        found: set[str] = set()
        total = 0
        for unit in units:
            if unit.status != "completed" or not unit.text:
                continue
            compact, index = _compact(unit.text)
            matches: list[tuple[int, int, str]] = []
            for term, key in keys:
                at = compact.find(key)
                while at >= 0:
                    matches.append((index[at], index[at + len(key) - 1] + 1, term))
                    at = compact.find(key, at + 1)
            if not matches:
                continue
            total += len(matches)
            matches.sort()
            # 가까운 일치는 한 문맥으로 묶되, 발췌 원문이 최대 길이를 넘기기 전에 분리한다.
            start, end, hit_terms, count = matches[0][0], matches[0][1], [matches[0]], 1
            for m_start, m_end, term in matches[1:]:
                merged_end = max(end, m_end)
                merged_left = max(0, start - CONTEXT_CHARS)
                merged_right = min(len(unit.text), merged_end + CONTEXT_CHARS)
                if (
                    m_start <= end + CONTEXT_CHARS
                    and merged_right - merged_left <= MAX_EXCERPT_CHARS
                ):
                    end = merged_end
                    hit_terms.append((m_start, m_end, term))
                    count += 1
                else:
                    clusters.append((unit, start, end, hit_terms, count))
                    start, end, hit_terms, count = m_start, m_end, [(m_start, m_end, term)], 1
            clusters.append((unit, start, end, hit_terms, count))
            found.update(term for _, _, term in matches)
        clusters.sort(key=lambda c: (-len({m[2] for m in c[3]}), -c[4], c[0].unit_no, c[1]))
        hits = tuple(self._hit(*c[:4]) for c in clusters[: max(1, min(limit, SEARCH_LIMIT))])
        notices = list(_failed_notice(failed))
        if not hits:
            notices.insert(0, _NO_HIT)
        return SearchResult(
            snapshot.status,
            info,
            hits=hits,
            total_matches=total,
            matched_terms=tuple(t for t in terms if t in found),
            unmatched_terms=tuple(t for t in terms if t not in found),
            failed_units=failed,
            notices=tuple(notices),
        )

    @staticmethod
    def _hit(
        unit: StoredUnit, start: int, end: int, matches: list[tuple[int, int, str]]
    ) -> SearchHit:
        left = max(0, start - CONTEXT_CHARS)
        right = min(len(unit.text), end + CONTEXT_CHARS)
        if right - left > MAX_EXCERPT_CHARS:
            if end - start >= MAX_EXCERPT_CHARS:
                left = start
                right = min(len(unit.text), left + MAX_EXCERPT_CHARS)
            else:
                pad = (MAX_EXCERPT_CHARS - (end - start)) // 2
                left = max(0, start - pad)
                right = min(len(unit.text), left + MAX_EXCERPT_CHARS)
                left = max(0, right - MAX_EXCERPT_CHARS)
        snippet = _SPACE.sub(" ", unit.text[left:right]).strip()
        snippet = ("…" if left > 0 else "") + snippet + ("…" if right < len(unit.text) else "")
        # 발췌 안에 일치 전체가 들어간 검색어만 표시하고, 잘린 일치는 따로 알린다.
        inside = [term for m_start, m_end, term in matches if left <= m_start and m_end <= right]
        return SearchHit(
            unit_no=unit.unit_no,
            location=location_label(unit.location_type, unit.unit_no),
            snippet=snippet,
            terms=tuple(dict.fromkeys(inside)),
            match_cut=len(inside) < len(matches),
            start_offset=left,
            end_offset=right,
            text=unit.text[left:right],
        )

    async def _read(
        self,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
        start: Position,
        end_unit: int | None,
        max_chars: int | None = None,
    ) -> ReadResult:
        # 호출한 쪽이 남은 입력 한도에 맞춰 읽을 양을 정할 수 있다. 없으면 기본 한도만큼 읽는다.
        limit = self._read_chars if max_chars is None else max(1, max_chars)
        if (
            start.unit_no < 1
            or start.offset < 0
            or (end_unit is not None and end_unit < start.unit_no)
        ):
            return ReadResult(
                "failed",
                FileInfo(attachment_id, None, None, None),
                error_code="invalid_position",
                notices=("시작 위치는 1 이상이고, 끝 위치는 시작 위치보다 작을 수 없습니다.",),
            )
        prepared = await self._prepare(user_id, activity_id, attachment_id, request_id)
        if isinstance(prepared, _Unavailable):
            return ReadResult(
                prepared.status,
                prepared.file,
                failed_units=prepared.failed_units,
                error_code=prepared.error_code,
                retryable=prepared.retryable,
                notices=prepared.notices,
            )
        info = self._info(prepared)
        snapshot = await self._repository.read_snapshot(
            user_id=user_id,
            extraction_id=prepared.extraction_id,
            start_unit=start.unit_no,
            end_unit=end_unit,
            start_offset=start.offset,
            max_chars=limit,
        )
        if snapshot.status == "in_progress":
            return ReadResult("in_progress", info, retryable=True, notices=(_IN_PROGRESS,))
        if snapshot.status == "failed":
            return ReadResult(
                "failed",
                info,
                failed_units=snapshot.failed_units,
                error_code=snapshot.error_code,
                notices=(_UNREADABLE,),
            )
        info = replace(info, total_units=snapshot.unit_count)
        failed = snapshot.failed_units
        total = snapshot.unit_count or 0
        last = min(end_unit or total, total)
        if start.unit_no > total:
            return ReadResult(
                "failed",
                info,
                failed_units=failed,
                error_code="position_out_of_range",
                notices=(f"읽을 수 있는 위치는 1~{total}입니다.",),
            )
        units = snapshot.units
        if units:
            info = replace(info, location_type=units[0].location_type)
        passages: list[Passage] = []
        used = 0
        next_position: Position | None = None
        read_end = start.unit_no
        for unit in units:
            offset = start.offset if unit.unit_no == start.unit_no else 0
            if offset > len(unit.text):
                return ReadResult(
                    "failed",
                    info,
                    failed_units=failed,
                    error_code="position_out_of_range",
                    notices=(f"이 위치의 원문은 {len(unit.text)}자까지입니다.",),
                )
            text = unit.text[offset:]
            if unit.status == "completed" and text and snapshot.has_text:
                room = limit - used
                if len(text) > room:
                    if passages:
                        next_position = Position(unit.unit_no, offset)
                        break
                    # 한 구간이 한도보다 길 때만 반환을 나누고 저장 원문은 그대로 둔다.
                    cut = _cut(text, room)
                    passages.append(self._passage(unit, offset, offset + cut))
                    next_position = Position(unit.unit_no, offset + cut)
                    read_end = unit.unit_no
                    break
                passages.append(self._passage(unit, offset, len(unit.text)))
                used += len(text)
            read_end = unit.unit_no
        if next_position is None and read_end < last:
            next_position = Position(read_end + 1)
        notices: list[str] = []
        if not passages and not snapshot.has_text:
            # 추출은 끝났지만 읽을 글자가 없다. 화면에는 처리 실패 파일로 보여야 한다.
            record_file_result(info.attachment_id, failed=True)
            return ReadResult(
                "failed",
                info,
                failed_units=failed,
                error_code="no_readable_content",
                notices=(_UNREADABLE,),
            )
        if snapshot.has_text:
            record_file_result(info.attachment_id, failed=False)
        if next_position is not None:
            notices.append(MORE_NOTICE)
        notices.extend(
            _failed_notice(tuple(f for f in failed if start.unit_no <= f.unit_no <= read_end))
        )
        return ReadResult(
            snapshot.status,
            info,
            passages=tuple(passages),
            read_range=range_label(info.location_type or "segment", start.unit_no, read_end, total),
            next_position=next_position,
            failed_units=failed,
            notices=tuple(notices),
        )

    @staticmethod
    def _passage(unit: StoredUnit, start: int, end: int) -> Passage:
        return Passage(
            unit_no=unit.unit_no,
            location=location_label(unit.location_type, unit.unit_no),
            text=unit.text[start:end],
            start_offset=start,
            end_offset=end,
            unit_complete=start == 0 and end == len(unit.text),
        )

    def _info(self, prepared: PreparedFile) -> FileInfo:
        return FileInfo(
            attachment_id=prepared.file.attachment_id,
            filename=prepared.file.filename,
            total_units=prepared.unit_count,
            location_type=None,
            extraction_id=prepared.extraction_id,
        )

    async def _prepare(
        self, user_id: int, activity_id: int, attachment_id: UUID, request_id: UUID
    ) -> PreparedFile | _Unavailable:
        """추출을 준비하고 결과를 실행별 실패 목록에 남긴다(진행 중은 남기지 않음)."""
        prepared = await self._prepare_once(user_id, activity_id, attachment_id, request_id)
        if isinstance(prepared, _Unavailable):
            if prepared.status == "failed":
                record_file_result(attachment_id, failed=True)
        return prepared

    async def _prepare_once(
        self, user_id: int, activity_id: int, attachment_id: UUID, request_id: UUID
    ) -> PreparedFile | _Unavailable:
        """추출 준비를 하고, 읽을 수 없으면 에이전트가 판단할 사유를 만든다."""
        empty = FileInfo(attachment_id, None, None, None)
        try:
            prepared = await self._flow.ensure_file_extracted(
                user_id=user_id,
                activity_id=activity_id,
                attachment_id=attachment_id,
                request_id=request_id,
            )
        except FileAccessError as error:
            return _Unavailable(
                "failed",
                empty,
                error.code,
                False,
                ("파일이 삭제되었거나 읽을 수 없는 상태입니다. 이 파일로는 진행하지 마세요.",),
            )
        except FileSourceError as error:
            notice = (
                "일시적인 문제로 파일을 받지 못했습니다. 잠시 뒤 다시 시도하세요."
                if error.retryable
                else _UNREADABLE
            )
            return _Unavailable("failed", empty, error.code, error.retryable, (notice,))
        info = FileInfo(
            prepared.file.attachment_id, prepared.file.filename, prepared.unit_count, None
        )
        if prepared.status == "in_progress":
            return _Unavailable("in_progress", info, None, True, (_IN_PROGRESS,))
        if prepared.status == "failed" or prepared.extraction_id is None:
            return _Unavailable(
                "failed",
                info,
                prepared.error_code,
                False,
                (_UNREADABLE,),
                prepared.failed_units,
            )
        return prepared
