"""프로그램 설명: 선택 경험의 인용 주변 원문과 확인 필요 범위 준비

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 경험 주변 원문·다른 후보 경계·미확인 범위 표시 [FO-252] |
| 2026.12.21 | 최진혁 | 함께 선택한 다른 후보 인용도 주변 구간 경계로 사용, 제출 전 전체 인용 경계 검사 추가 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/selected_context.py`에서 `tools/experience_organize/context.py`로 이동 [FO-252] |

주변 구간은 맥락 확인용이며 선택 경험의 사실이나 문서 전체 확인으로 확정하지 않는다.
호출자는 인증·소유권·원본 접근 상태를 별도로 검증해야 한다.
"""

from copy import deepcopy
from dataclasses import dataclass
from typing import Literal

from pydantic import JsonValue

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceSelection,
    SelectionSubmission,
)


@dataclass(frozen=True)
class ContextWindow:
    """인용과 같은 확보 원문의 주변 글자. 주변 내용의 경험 소속은 미확인이다."""

    candidate_id: str
    source_ref: str
    source_location: dict[str, JsonValue]
    start: int
    end: int
    quote_start: int
    quote_end: int
    text: str
    has_more_before: bool
    has_more_after: bool
    before_blocked: bool
    after_blocked: bool
    source_may_be_partial: bool


@dataclass(frozen=True)
class ContextIssue:
    candidate_id: str
    source_ref: str
    start: int
    end: int
    reason: Literal["overlapping_candidate", "source_position_unknown", "context_budget_exceeded"]


@dataclass(frozen=True)
class SelectedContext:
    """주변 구간·미확인 구간과 다음 인용 위치. 후보 전체 확인을 뜻하지 않는다."""

    windows: tuple[ContextWindow, ...]
    issues: tuple[ContextIssue, ...]
    next_index: int | None


@dataclass(frozen=True)
class ContextExtension:
    """기존 인용 주변을 한 방향으로 더 읽은 미확인 문맥."""

    candidate_id: str
    source_ref: str
    source_location: dict[str, JsonValue]
    start: int
    end: int
    text: str
    direction: Literal["before", "after"]
    next_offset: int | None
    blocked_by_other: bool
    source_may_be_partial: bool


def _origin(source: SourceEvidence) -> tuple[tuple[str, str], int | None, int | None]:
    """원본 식별자·단위·글자 기준점. 위치가 불명확하면 기준점은 None이다."""
    location = source.location
    if source.kind == "file" and isinstance(location.get("file_id"), str):
        root = ("file", str(location["file_id"]))
        unit = location.get("unit_no")
        start = location.get("start_offset")
        end = location.get("end_offset")
        if (
            not isinstance(unit, int)
            or isinstance(unit, bool)
            or not isinstance(start, int)
            or isinstance(start, bool)
            or not isinstance(end, int)
            or isinstance(end, bool)
            or start < 0
            or end - start != len(source.text)
        ):
            return root, None, None
        return root, unit, start
    if source.kind == "message" and isinstance(location.get("message_id"), (str, int)):
        root = ("message", str(location["message_id"]))
        start = location.get("start_offset", 0)
        end = location.get("end_offset", len(source.text))
        if (
            not isinstance(start, int)
            or isinstance(start, bool)
            or not isinstance(end, int)
            or isinstance(end, bool)
            or start < 0
            or end - start != len(source.text)
        ):
            return root, None, None
        return root, 1, start
    return ("source", source.source_id), 1, 0


def _prepare(
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...],
):
    """선택 인용 목록과 모든 후보 인용(후보 ID·구간·원문)을 준비한다."""
    if submission.selection_id != selection.selection_id:
        raise ValueError("선택 ID가 일치하지 않습니다.")
    selection.validate_sources(sources)
    chosen = set(submission.candidate_ids)
    if chosen - {candidate.candidate_id for candidate in selection.candidates}:
        raise ValueError("이번 선택에 없는 후보가 포함됐습니다.")
    by_id = {source.source_id: source for source in sources}
    others = []
    entries = []
    for candidate in selection.candidates:
        if not candidate.source_spans:
            raise ValueError("모든 후보의 확인된 인용 구간이 필요합니다.")
        for span in candidate.source_spans:
            selected = candidate.candidate_id in chosen
            if selected:
                entries.append((candidate.candidate_id, span))
            others.append((candidate.candidate_id, selected, span, by_id[span.source_ref]))
    return by_id, entries, others


def _bounds(source: SourceEvidence, candidate_id: str, span: CandidateSourceSpan, others):
    """다른 후보의 알려진 인용을 넘지 않는 범위와 실패 사유를 계산한다.

    선택하지 않은 후보와 겹치면 실패한다. 함께 선택한 후보의 인용은 겹쳐도 실패하지 않지만
    겹치지 않는 인용은 경계로 써서 한 경험의 주변 구간에 다른 경험 문장이 섞이지 않게 한다.
    """
    root, unit, base = _origin(source)
    other = []
    for other_id, selected, other_span, other_source in others:
        if other_id == candidate_id:
            continue
        if other_span.source_ref == span.source_ref:
            position = (other_span.start, other_span.end)
        else:
            other_root, other_unit, other_base = _origin(other_source)
            if root != other_root:
                continue
            if unit is None or other_unit is None or base is None or other_base is None:
                return None, "source_position_unknown"
            if unit != other_unit:
                continue
            position = (other_base + other_span.start - base, other_base + other_span.end - base)
        overlaps = position[0] < span.end and position[1] > span.start
        if overlaps and not selected:
            return None, "overlapping_candidate"
        if not overlaps:
            other.append(position)
    left = max(0, max((end for start, end in other if end <= span.start), default=0))
    right = min(
        len(source.text),
        min((start for start, end in other if start >= span.end), default=len(source.text)),
    )
    return (left, right), None


def selection_boundary_issues(
    *,
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...],
) -> tuple[ContextIssue, ...]:
    """입력 예산과 관계없이 선택한 모든 인용의 후보 겹침·위치 불명을 검사한다."""
    by_id, entries, others = _prepare(selection, submission, sources)
    issues = []
    for candidate_id, span in entries:
        _, problem = _bounds(by_id[span.source_ref], candidate_id, span, others)
        if problem:
            issues.append(
                ContextIssue(candidate_id, span.source_ref, span.start, span.end, problem)
            )
    return tuple(issues)


def _source_may_be_partial(source: SourceEvidence) -> bool:
    location = source.location
    start_offset = location.get("start_offset")
    end_offset = location.get("end_offset")
    total_length = location.get("text_length")
    return bool(
        source.kind == "file"
        or isinstance(start_offset, int)
        and start_offset > 0
        or isinstance(end_offset, int)
        and isinstance(total_length, int)
        and end_offset < total_length
    )


def selected_context(
    *,
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...],
    radius_chars: int = 800,
    max_total_chars: int = 30_000,
    start_index: int = 0,
) -> SelectedContext:
    """선택 인용 주변을 확보하되 다른 후보의 알려진 인용과 예산을 넘지 않는다."""
    if radius_chars < 0 or max_total_chars <= 0 or start_index < 0:
        raise ValueError("주변 길이와 시작 위치는 0 이상, 전체 길이는 양수여야 합니다.")
    by_id, entries, others = _prepare(selection, submission, sources)
    if start_index > len(entries):
        raise ValueError("이어 읽을 인용 위치가 범위를 벗어났습니다.")
    remaining = max_total_chars
    windows: list[ContextWindow] = []
    issues: list[ContextIssue] = []
    for index in range(start_index, len(entries)):
        candidate_id, span = entries[index]
        source = by_id[span.source_ref]
        bounds, problem = _bounds(source, candidate_id, span, others)
        if problem:
            issues.append(
                ContextIssue(candidate_id, span.source_ref, span.start, span.end, problem)
            )
            continue
        quote_size = span.end - span.start
        if quote_size > remaining:
            if windows:
                return SelectedContext(tuple(windows), tuple(issues), index)
            issues.append(
                ContextIssue(
                    candidate_id, span.source_ref, span.start, span.end, "context_budget_exceeded"
                )
            )
            continue
        left_bound, right_bound = bounds
        desired_start = max(left_bound, span.start - radius_chars)
        desired_end = min(right_bound, span.end + radius_chars)
        allowance = remaining - quote_size
        prefix = span.start - desired_start
        suffix = desired_end - span.end
        left_extra = min(prefix, (allowance + 1) // 2)
        right_extra = min(suffix, allowance - left_extra)
        left_extra = min(prefix, allowance - right_extra)
        start = span.start - left_extra
        end = span.end + right_extra
        remaining -= end - start
        location = source.location
        windows.append(
            ContextWindow(
                candidate_id=candidate_id,
                source_ref=span.source_ref,
                source_location=deepcopy(location),
                start=start,
                end=end,
                quote_start=span.start,
                quote_end=span.end,
                text=source.text[start:end],
                has_more_before=start > 0,
                has_more_after=end < len(source.text),
                before_blocked=left_bound > 0,
                after_blocked=right_bound < len(source.text),
                source_may_be_partial=_source_may_be_partial(source),
            )
        )
    return SelectedContext(tuple(windows), tuple(issues), None)


def extend_selected_context(
    *,
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...],
    candidate_id: str,
    source_ref: str,
    quote_start: int,
    quote_end: int,
    direction: Literal["before", "after"],
    from_offset: int,
    max_chars: int = 3000,
) -> ContextExtension:
    """선택 인용의 앞 또는 뒤를 이어 읽고 다음 위치를 반환한다."""
    if direction not in ("before", "after") or type(from_offset) is not int:
        raise ValueError("읽기 방향 또는 위치가 올바르지 않습니다.")
    if type(max_chars) is not int or not 0 < max_chars <= 30_000:
        raise ValueError("읽을 길이는 1부터 30000자까지 허용합니다.")
    by_id, entries, others = _prepare(selection, submission, sources)
    span = next(
        (
            item
            for candidate, item in entries
            if candidate == candidate_id
            and item.source_ref == source_ref
            and item.start == quote_start
            and item.end == quote_end
        ),
        None,
    )
    if span is None:
        raise ValueError("선택한 후보의 인용 구간이 아닙니다.")
    source = by_id[source_ref]
    bounds, problem = _bounds(source, candidate_id, span, others)
    if problem:
        raise ValueError(problem)
    left, right = bounds
    if direction == "before":
        if not left <= from_offset <= span.start:
            raise ValueError("이어 읽을 위치가 허용 범위를 벗어났습니다.")
        start, end = max(left, from_offset - max_chars), from_offset
        next_offset = start if start > left else None
        blocked = left > 0 and start == left
    else:
        if not span.end <= from_offset <= right:
            raise ValueError("이어 읽을 위치가 허용 범위를 벗어났습니다.")
        start, end = from_offset, min(right, from_offset + max_chars)
        next_offset = end if end < right else None
        blocked = right < len(source.text) and end == right
    return ContextExtension(
        candidate_id,
        source_ref,
        deepcopy(source.location),
        start,
        end,
        source.text[start:end],
        direction,
        next_offset,
        blocked,
        _source_may_be_partial(source),
    )
