"""프로그램 설명: 선택 경험이 확보한 파일 원문 밖으로 이어질 때 이웃 원문 추가 조회

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 선택 인용의 앞뒤 쪽 추가 조회·다른 후보 경계·읽지 못한 쪽·접근/추출 변경 확인 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/selected_file_context.py`에서 `tools/experience_organize/file_context.py`로 이동 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 정보 없이 저장한 위치·경계로 이어 읽는 read_from 분리 [FO-252] |

## 역할

`context`(selected_context)는 이미 확보한 원문 안에서만 앞뒤를 읽는다. 선택한 경험이 쪽 경계를 넘어
이어질 수 있으면 이 모듈이 같은 파일의 이웃 원문을 한 번에 한 구간씩 더 읽는다.

- 현재 활동의 첨부인지 매번 다시 확인하고, 처음 읽은 추출본과 달라지면 읽지 않는다.
- 다른 후보(함께 선택한 후보 포함)의 인용 앞에서 멈춘다. 위치를 알 수 없으면 읽지 않는다.
- 읽지 못한 쪽은 건너뛰되 결과에 남긴다. 파일 처음·끝에 닿으면 알린다.
- 읽은 원문은 경험 소속이 확인되지 않은 맥락이다. 요청 실행권·취소 확인은 호출자가 담당한다.
"""

import re
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from features.experience_agent.agent.context import ContextRequest
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.integrations.files.catalog import (
    ActivityFileRepository,
    FileAccessError,
)
from features.experience_agent.integrations.files.reader import FileReader, ReadResult
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.sources.context import (
    _bounds,
    _origin,
    _prepare,
)
from features.experience_agent.tools.file_lookup.tool import _source

# 한 번에 더 읽을 수 있는 최대 글자 수. 실제 양은 호출자의 입력 예산으로 정한다.
MAX_FETCH_CHARS = 30_000
# 비어 있거나 읽지 못한 쪽을 한 번 호출에서 건너뛸 수 있는 최대 쪽 수.
MAX_UNITS_PER_FETCH = 3
_FILE_SOURCE_ID = re.compile(
    r"file:(?P<file>[0-9a-fA-F-]{36}):(?P<extraction>[0-9a-fA-F-]{36}):\d+:\d+-\d+"
)

FetchStatus = Literal[
    "read",
    "blocked",
    "file_boundary",
    "unreadable",
    "access_denied",
    "extraction_changed",
    "not_file_source",
    "position_unknown",
    "overlapping_candidate",
]


@dataclass(frozen=True)
class UnreadUnit:
    """건너뛴 읽지 못한 쪽·구간."""

    unit_no: int
    error_code: str


@dataclass(frozen=True)
class FetchedFileContext:
    """추가로 읽은 이웃 원문. source가 없으면 status가 이유를 알린다."""

    candidate_id: str
    source_ref: str
    direction: Literal["before", "after"]
    status: FetchStatus
    source: SourceEvidence | None = None
    next_position: tuple[int, int] | None = None
    blocked_by_other: bool = False
    reached_file_boundary: bool = False
    unread_units: tuple[UnreadUnit, ...] = ()
    error_code: str | None = None
    retryable: bool = False


@dataclass(frozen=True)
class _Segment:
    """한 쪽 안에서 이어 읽은 원문과 마지막 읽기 결과."""

    text: str
    start: int
    end: int
    more_in_unit: bool
    last: ReadResult


class _StopReadError(Exception):
    """읽기를 멈추고 그대로 돌려줄 결과."""

    def __init__(self, status: FetchStatus, **values) -> None:
        self.status = status
        self.values = values


@dataclass(frozen=True)
class FileReadingPlan:
    """선택 인용이 있는 파일 원문의 위치와 넘지 않을 다른 후보 인용 범위."""

    file_id: str
    extraction_id: str
    unit_no: int
    start_offset: int
    length: int
    blocked_before: bool
    blocked_after: bool
    stops: tuple[tuple[int, int, int], ...]


def file_reading_plan(*, sources, others, candidate_id: str, span) -> "FileReadingPlan | str":
    """이웃 원문을 읽을 위치·경계를 계산한다. 읽을 수 없으면 FetchStatus 값을 돌려준다."""
    source = sources[span.source_ref]
    root, unit, base = _origin(source)
    matched = _FILE_SOURCE_ID.fullmatch(source.source_id)
    if source.kind != "file" or root[0] != "file":
        return "not_file_source"
    if unit is None or base is None or matched is None or matched["file"] != root[1]:
        return "position_unknown"
    bounds, problem = _bounds(source, candidate_id, span, others)
    if problem:
        return problem
    left, right = bounds  # type: ignore[misc]
    quote = (unit, base + span.start, base + span.end)
    stops: list[tuple[int, int, int]] = []
    for other_id, _, other_span, other_source in others:
        if other_id == candidate_id:
            continue
        other_root, other_unit, other_base = _origin(other_source)
        if other_root != root:
            continue
        if other_unit is None or other_base is None:
            return "position_unknown"
        stop = (other_unit, other_base + other_span.start, other_base + other_span.end)
        # 함께 선택해 인용이 겹치는 후보는 _bounds와 같이 경계로 쓰지 않는다.
        if stop[0] == quote[0] and stop[1] < quote[2] and stop[2] > quote[1]:
            continue
        stops.append(stop)
    return FileReadingPlan(
        file_id=root[1],
        extraction_id=matched["extraction"],
        unit_no=unit,
        start_offset=base,
        length=len(source.text),
        blocked_before=left > 0,
        blocked_after=right < len(source.text),
        stops=tuple(sorted(set(stops))),
    )


class SelectedFileContextFetcher:
    """선택 인용이 확보 원문 끝에 닿았을 때 같은 파일의 이웃 원문을 더 읽는다."""

    def __init__(self, *, catalog: ActivityFileRepository, reader: FileReader) -> None:
        self._catalog = catalog
        self._reader = reader

    async def fetch(
        self,
        *,
        request: ContextRequest,
        selection: ExperienceSelection,
        submission: SelectionSubmission,
        sources: tuple[SourceEvidence, ...],
        candidate_id: str,
        source_ref: str,
        quote_start: int,
        quote_end: int,
        direction: Literal["before", "after"],
        from_position: tuple[int, int] | None = None,
        max_chars: int = 3000,
    ) -> FetchedFileContext:
        """처음에는 원문 경계에서, 이후에는 직전 결과의 next_position에서 한 구간 읽는다."""
        if direction not in ("before", "after"):
            raise ValueError("읽기 방향이 올바르지 않습니다.")
        if type(max_chars) is not int or not 0 < max_chars <= MAX_FETCH_CHARS:
            raise ValueError(f"읽을 길이는 1부터 {MAX_FETCH_CHARS}자까지 허용합니다.")
        if (selection.user_id, selection.activity_id) != (request.user_id, request.activity_id):
            raise ValueError("선택과 현재 요청의 사용자·활동이 일치하지 않습니다.")
        by_id, entries, others = _prepare(selection, submission, sources)
        span = next(
            (
                item
                for chosen_id, item in entries
                if chosen_id == candidate_id
                and item.source_ref == source_ref
                and item.start == quote_start
                and item.end == quote_end
            ),
            None,
        )
        if span is None:
            raise ValueError("선택한 후보의 인용 구간이 아닙니다.")

        def result(status: FetchStatus, **values) -> FetchedFileContext:
            return FetchedFileContext(candidate_id, source_ref, direction, status, **values)

        plan = file_reading_plan(sources=by_id, others=others, candidate_id=candidate_id, span=span)
        if isinstance(plan, str):
            return result(plan)  # type: ignore[arg-type]
        if (direction == "before" and plan.blocked_before) or (
            direction == "after" and plan.blocked_after
        ):
            # 확보한 원문 안에서 이미 다른 후보 인용에 막혔다.
            return result("blocked", blocked_by_other=True)
        edge = (
            (plan.unit_no, plan.start_offset)
            if direction == "before"
            else (plan.unit_no, plan.start_offset + plan.length)
        )
        position = edge if from_position is None else from_position
        if (
            not isinstance(position, tuple)
            or len(position) != 2
            or any(type(value) is not int for value in position)
            or position[0] < 1
            or position[1] < 0
            or (direction == "before" and position > edge)
            or (direction == "after" and position < edge)
        ):
            raise ValueError("이어 읽을 위치가 선택 인용 바깥 방향이 아닙니다.")

        return await self.read_from(
            request=request,
            candidate_id=candidate_id,
            source_ref=source_ref,
            file_id=plan.file_id,
            extraction_id=plan.extraction_id,
            direction=direction,
            position=position,
            stops=plan.stops,
            max_chars=max_chars,
        )

    async def read_from(
        self,
        *,
        request: ContextRequest,
        candidate_id: str,
        source_ref: str,
        file_id: str,
        extraction_id: str,
        direction: Literal["before", "after"],
        position: tuple[int, int],
        stops: tuple[tuple[int, int, int], ...],
        max_chars: int = 3000,
    ) -> FetchedFileContext:
        """정해진 위치에서 한 방향으로 읽는다. stops는 넘지 않을 (쪽, 시작, 끝) 범위다.

        선택 이후처럼 선택 정보가 없을 때는 미리 계산해 둔 위치·경계로 이어 읽는다.
        """
        if direction not in ("before", "after"):
            raise ValueError("읽기 방향이 올바르지 않습니다.")
        if type(max_chars) is not int or not 0 < max_chars <= MAX_FETCH_CHARS:
            raise ValueError(f"읽을 길이는 1부터 {MAX_FETCH_CHARS}자까지 허용합니다.")
        if (
            not isinstance(position, tuple)
            or len(position) != 2
            or any(type(value) is not int for value in position)
            or position[0] < 1
            or position[1] < 0
        ):
            raise ValueError("읽을 위치가 올바르지 않습니다.")
        if any(
            len(stop) != 3 or any(type(value) is not int for value in stop) or stop[1] > stop[2]
            for stop in stops
        ):
            raise ValueError("읽기 경계 형식이 올바르지 않습니다.")

        def result(status: FetchStatus, **values) -> FetchedFileContext:
            return FetchedFileContext(candidate_id, source_ref, direction, status, **values)

        attachment = UUID(file_id)
        extraction = UUID(extraction_id)
        try:
            request_id = await self._catalog.latest_request_id(
                user_id=int(request.user_id),
                activity_id=int(request.activity_id),
                attachment_id=attachment,
            )
        except FileAccessError as error:
            return result("access_denied", error_code=error.code)
        scope = {
            "user_id": int(request.user_id),
            "activity_id": int(request.activity_id),
            "attachment_id": attachment,
            "request_id": request_id,
        }
        unread: list[UnreadUnit] = []
        try:
            if direction == "after":
                return await self._after(
                    scope, extraction, stops, position, max_chars, unread, result
                )
            return await self._before(scope, extraction, stops, position, max_chars, unread, result)
        except _StopReadError as stop:
            return result(stop.status, unread_units=tuple(unread), **stop.values)

    async def _after(self, scope, extraction, stops, position, max_chars, unread, result):
        unit_no, offset = position
        for _ in range(MAX_UNITS_PER_FETCH):
            in_unit = [(start, end) for unit, start, end in stops if unit == unit_no]
            if any(start <= offset < end for start, end in in_unit):
                raise _StopReadError("blocked", blocked_by_other=True)
            nearest = min((start for start, _ in in_unit if start >= offset), default=None)
            limit = max_chars if nearest is None else min(max_chars, nearest - offset)
            if limit == 0:
                raise _StopReadError("blocked", blocked_by_other=True)
            segment = await self._collect(
                scope, extraction, unit_no, offset, offset + limit, unread
            )
            if segment is None:
                # 읽지 못한 쪽은 unread에 남기고 다음 쪽으로 넘어간다.
                unit_no, offset = unit_no + 1, 0
                continue
            total = segment.last.file.total_units or 0
            if not segment.text:
                if total and unit_no >= total:
                    raise _StopReadError("file_boundary", reached_file_boundary=True)
                unit_no, offset = unit_no + 1, 0
                continue
            blocked = nearest is not None and segment.end == nearest
            boundary = False
            if blocked:
                following = None
            elif segment.more_in_unit:
                following = (unit_no, segment.end)
            elif total and unit_no >= total:
                following, boundary = None, True
            else:
                following = (unit_no + 1, 0)
            return result(
                "read",
                source=self._source(segment, unit_no),
                next_position=following,
                blocked_by_other=blocked,
                reached_file_boundary=boundary,
                unread_units=tuple(unread),
            )
        return result(
            "unreadable",
            error_code="too_many_unreadable_units",
            next_position=(unit_no, offset),
            unread_units=tuple(unread),
        )

    async def _before(self, scope, extraction, stops, position, max_chars, unread, result):
        unit_no, offset = position
        for _ in range(MAX_UNITS_PER_FETCH):
            if offset == 0:
                if unit_no <= 1:
                    raise _StopReadError("file_boundary", reached_file_boundary=True)
                unit_no -= 1
                # 앞쪽은 끝 위치를 알아야 하므로 쪽 전체를 읽은 뒤 뒷부분만 쓴다.
                segment = await self._collect(scope, extraction, unit_no, 0, None, unread)
                if segment is None or not segment.text:
                    continue
                full_text, offset = segment.text, segment.end
            else:
                full_text = None
            in_unit = [(start, end) for unit, start, end in stops if unit == unit_no]
            if any(start < offset <= end for start, end in in_unit):
                raise _StopReadError("blocked", blocked_by_other=True)
            nearest = max((end for _, end in in_unit if end <= offset), default=0)
            begin = max(0, offset - max_chars, nearest)
            if full_text is None:
                segment = await self._collect(scope, extraction, unit_no, begin, offset, unread)
                if segment is None or segment.end != offset:
                    raise _StopReadError(
                        "unreadable", error_code="range_changed", next_position=(unit_no, offset)
                    )
            else:
                segment = _Segment(full_text[begin:], begin, offset, False, segment.last)
            blocked = nearest > 0 and begin == nearest
            boundary = not blocked and unit_no == 1 and begin == 0
            following = None if blocked or boundary else (unit_no, begin)
            return result(
                "read",
                source=self._source(segment, unit_no),
                next_position=following,
                blocked_by_other=blocked,
                reached_file_boundary=boundary,
                unread_units=tuple(unread),
            )
        return result(
            "unreadable",
            error_code="too_many_unreadable_units",
            next_position=(unit_no, 0),
            unread_units=tuple(unread),
        )

    async def _collect(self, scope, extraction, unit_no, start, end, unread) -> _Segment | None:
        """한 쪽의 [start, end) 원문을 나눠 읽어 잇는다. end가 없으면 쪽 끝까지 읽는다.

        읽지 못한 쪽이면 unread에 남기고 None을 돌려준다.
        """
        parts: list[str] = []
        cursor = start
        last: ReadResult | None = None
        more = False
        while end is None or cursor < end:
            room = MAX_FETCH_CHARS if end is None else end - cursor
            read = await self._reader.read_extracted_range(
                **scope,
                start_unit=unit_no,
                end_unit=unit_no,
                start_offset=cursor,
                max_chars=room,
            )
            if read.file.extraction_id is not None and read.file.extraction_id != extraction:
                raise _StopReadError("extraction_changed")
            failed = {item.unit_no: item.error_code for item in read.failed_units}
            if read.status == "failed" and read.error_code == "position_out_of_range":
                if unit_no > (read.file.total_units or 0):
                    raise _StopReadError("file_boundary", reached_file_boundary=True)
                raise _StopReadError(
                    "unreadable",
                    error_code="position_out_of_range",
                    next_position=(unit_no, cursor),
                )
            if read.status not in ("completed", "partial"):
                raise _StopReadError(
                    "unreadable",
                    error_code=read.error_code,
                    retryable=read.retryable,
                    next_position=(unit_no, cursor),
                )
            last = read
            if not read.passages:
                if unit_no in failed and not parts:
                    unread.append(UnreadUnit(unit_no, failed[unit_no]))
                    return None
                more = False
                break
            passage = read.passages[0]
            if passage.unit_no != unit_no or passage.start_offset != cursor:
                raise _StopReadError(
                    "unreadable", error_code="range_changed", next_position=(unit_no, cursor)
                )
            parts.append(passage.text)
            cursor = passage.end_offset
            more = read.next_position is not None and read.next_position.unit_no == unit_no
            if not more:
                break
        if last is None:
            return None
        return _Segment("".join(parts), start, cursor, more, last)

    @staticmethod
    def _source(segment: _Segment, unit_no: int) -> SourceEvidence:
        info = segment.last.file
        return _source(
            info,
            unit_no,
            info.location_type or "segment",
            segment.start,
            segment.end,
            segment.text,
        )
