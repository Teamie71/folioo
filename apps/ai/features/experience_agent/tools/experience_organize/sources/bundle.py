"""프로그램 설명: 선택한 경험별 인용·주변 원문 묶음 준비

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 선택 경험별 인용·주변 원문·이웃 쪽 추가 조회와 이어 읽을 위치·경계 기록, 처음 읽는 양 상한, 경험 사이 공유 구간 표시 [FO-252] |
| 2026.12.21 | 최진혁 | 인용과 같은 범위뿐인 주변 원문은 제외 [FO-252] |
| 2026.12.21 | 최진혁 | 읽지 못했거나 담지 못한 범위 기록을 경험별 첫 인용에 남겨 상태와 함께 보존 [FO-252] |

## 역할

선택을 확정한 뒤 경험 정리에 넘길 원문을 경험(후보)별로 만든다.

- 인용(role quote): 후보를 만든 원문 구간. 그 경험에 속한다고 확인된 근거다.
- 주변 원문(role context): 인용 앞뒤와 이웃 쪽. 경험 소속이 확인되지 않은 맥락이며
  계획 단계에서 확인(coverage confirmed)해야 근거로 쓸 수 있다.
- 모든 출처에 selection_id·candidate_id를 기록해 다른 경험 원문과 섞이지 않게 한다.
- 파일 원문 끝에 닿은 주변 원문에는 더 읽을 위치와 넘지 않을 다른 후보 인용 범위(extend)를
  남긴다. 완료된 선택은 실행 상태에서 사라지므로 이후 추가 조회는 이 기록만 사용한다.
- 처음 이웃 쪽을 읽는 전체 양에 상한을 둔다. 넘으면 읽지 않고 이어 읽을 위치만 남긴다.
- 함께 고른 두 경험 사이 문장은 양쪽 주변 원문에 모두 들어갈 수 있다. 이 구간에는
  shared_with(같은 원문을 가진 다른 경험)를 표시해 한 사실을 두 경험에 중복 반영하지 않게 한다.

인증·요청 실행권·파일 접근 확인은 호출자와 SelectedFileContextFetcher가 담당한다.
"""

from dataclasses import dataclass
from typing import Literal

from pydantic import JsonValue

from features.experience_agent.agent.context import ContextRequest
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.sources.context import (
    _origin,
    _prepare,
    selected_context,
    selection_boundary_issues,
)
from features.experience_agent.tools.experience_organize.sources.evidence import selected_evidence
from features.experience_agent.tools.experience_organize.sources.file_context import (
    FileReadingPlan,
    SelectedFileContextFetcher,
    file_reading_plan,
)

QUOTE_ROLE = "quote"
CONTEXT_ROLE = "context"
# 처음 준비하는 주변 원문 전체 글자 수와 이웃 쪽을 한 방향으로 처음 읽는 글자 수.
DEFAULT_CONTEXT_CHARS = 30_000
DEFAULT_FETCH_CHARS = 3_000
# 인용 출처에 남기는 묶음 기록(읽지 못했거나 담지 못한 범위) 키.
NOTES_KEY = "bundle_notes"
# 처음 묶음을 만들 때 이웃 쪽을 읽는 전체 글자 수 상한.
DEFAULT_FETCH_TOTAL_CHARS = 30_000

Direction = Literal["before", "after"]


@dataclass(frozen=True)
class SelectedSources:
    """경험별 인용·주변 원문과 읽지 못했거나 담지 못한 범위 기록."""

    sources: tuple[SourceEvidence, ...]
    notes: tuple[dict[str, JsonValue], ...]


def extend_record(
    plan: FileReadingPlan | dict, direction: Direction, position: tuple[int, int]
) -> dict[str, JsonValue]:
    """이어 읽을 위치와 파일·추출본·다른 후보 경계를 JSON으로 남긴다."""
    if isinstance(plan, FileReadingPlan):
        file_id, extraction_id, stops = plan.file_id, plan.extraction_id, plan.stops
    else:
        file_id, extraction_id = plan["file_id"], plan["extraction_id"]
        stops = tuple(tuple(item) for item in plan["stops"])
    return {
        "direction": direction,
        "file_id": file_id,
        "extraction_id": extraction_id,
        "position": [position[0], position[1]],
        "stops": [list(item) for item in stops],
    }


def context_source(
    *,
    selection_id: str,
    candidate_id: str,
    index: int | str,
    kind: str,
    text: str,
    location: dict[str, JsonValue],
) -> SourceEvidence:
    """경험 소속이 확인되지 않은 주변 원문 출처. ID에 선택·후보·순번을 담는다."""
    return SourceEvidence(
        source_id=f"selection:{selection_id}:context:{candidate_id}:{index}",
        kind=kind,
        text=text,
        location={
            **location,
            "role": CONTEXT_ROLE,
            "selection_id": selection_id,
            "candidate_id": candidate_id,
        },
    )


async def build_selected_sources(
    *,
    request: ContextRequest,
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...],
    fetcher: SelectedFileContextFetcher | None = None,
    context_chars: int = DEFAULT_CONTEXT_CHARS,
    fetch_chars: int = DEFAULT_FETCH_CHARS,
    fetch_total_chars: int = DEFAULT_FETCH_TOTAL_CHARS,
) -> SelectedSources:
    """선택한 경험마다 인용·주변 원문을 만들고, 파일 끝에 닿으면 이웃 쪽을 한 번 더 읽는다."""
    if (selection.user_id, selection.activity_id) != (request.user_id, request.activity_id):
        raise ValueError("선택과 현재 요청의 사용자·활동이 일치하지 않습니다.")
    if selection_boundary_issues(selection=selection, submission=submission, sources=sources):
        raise ValueError("선택한 인용이 다른 후보와 겹치거나 위치를 알 수 없습니다.")
    selection_id = str(selection.selection_id)
    quotes = tuple(
        item.model_copy(update={"location": {**item.location, "role": QUOTE_ROLE}})
        for item in selected_evidence(selection=selection, submission=submission, sources=sources)
    )
    windows = selected_context(
        selection=selection,
        submission=submission,
        sources=sources,
        max_total_chars=context_chars,
    )
    by_id, entries, others = _prepare(selection, submission, sources)
    notes: list[dict[str, JsonValue]] = [
        {
            "candidate_id": issue.candidate_id,
            "source_ref": issue.source_ref,
            "reason": issue.reason,
        }
        for issue in windows.issues
    ]
    if windows.next_index is not None:
        for candidate_id, span in entries[windows.next_index :]:
            notes.append(
                {
                    "candidate_id": candidate_id,
                    "source_ref": span.source_ref,
                    "reason": "context_not_loaded",
                }
            )
    counters: dict[str, int] = {}
    contexts: list[SourceEvidence] = []
    fetch_budget = fetch_total_chars

    def next_index(candidate_id: str) -> int:
        counters[candidate_id] = counters.get(candidate_id, 0) + 1
        return counters[candidate_id]

    for window in windows.windows:
        span = next(
            item
            for candidate_id, item in entries
            if candidate_id == window.candidate_id
            and item.source_ref == window.source_ref
            and (item.start, item.end) == (window.quote_start, window.quote_end)
        )
        original = by_id[window.source_ref]
        plan = (
            file_reading_plan(
                sources=by_id, others=others, candidate_id=window.candidate_id, span=span
            )
            if original.kind == "file"
            else None
        )
        frontiers: list[tuple[Direction, tuple[int, int]]] = []
        if isinstance(plan, FileReadingPlan):
            if window.start == 0 and not window.before_blocked and not plan.blocked_before:
                frontiers.append(("before", (plan.unit_no, plan.start_offset)))
            if (
                window.end == len(original.text)
                and not window.after_blocked
                and not plan.blocked_after
            ):
                frontiers.append(("after", (plan.unit_no, plan.start_offset + plan.length)))
        remaining: list[tuple[Direction, tuple[int, int]]] = []
        fetched: list[tuple[str, str, dict[str, JsonValue]]] = []
        for direction, position in frontiers:
            if fetcher is None or fetch_budget <= 0:
                # 읽지 않은 방향은 이어 읽을 위치로 남겨 계획 단계에서 필요할 때 읽는다.
                remaining.append((direction, position))
                continue
            result = await fetcher.read_from(
                request=request,
                candidate_id=window.candidate_id,
                source_ref=window.source_ref,
                file_id=plan.file_id,  # type: ignore[union-attr]
                extraction_id=plan.extraction_id,  # type: ignore[union-attr]
                direction=direction,
                position=position,
                stops=plan.stops,  # type: ignore[union-attr]
                max_chars=min(fetch_chars, fetch_budget),
            )
            if result.source is not None:
                fetch_budget -= len(result.source.text)
            for unread in result.unread_units:
                notes.append(
                    {
                        "candidate_id": window.candidate_id,
                        "source_ref": window.source_ref,
                        "reason": "unit_unreadable",
                        "unit_no": unread.unit_no,
                        "error_code": unread.error_code,
                    }
                )
            if result.status != "read" or result.source is None:
                if result.status not in ("blocked", "file_boundary"):
                    notes.append(
                        {
                            "candidate_id": window.candidate_id,
                            "source_ref": window.source_ref,
                            "reason": result.status,
                            "direction": direction,
                            "error_code": result.error_code,
                        }
                    )
                continue
            location: dict[str, JsonValue] = {
                **result.source.location,
                "file_source_id": result.source.source_id,
                "direction": direction,
                "extend": (
                    [extend_record(plan, direction, result.next_position)]  # type: ignore[arg-type]
                    if result.next_position is not None
                    else []
                ),
            }
            fetched.append((result.source.kind, result.source.text, location))
        # 인용과 같은 범위뿐인 주변 원문은 새 정보가 없어 계획 모델을 헷갈리게 하므로 뺀다.
        redundant = (window.start, window.end) == (window.quote_start, window.quote_end)
        if not (redundant and not remaining):
            contexts.append(
                context_source(
                    selection_id=selection_id,
                    candidate_id=window.candidate_id,
                    index=next_index(window.candidate_id),
                    kind=original.kind,
                    text=window.text,
                    location={
                        "source_ref": window.source_ref,
                        "source_location": window.source_location,
                        "start": window.start,
                        "end": window.end,
                        "quote_start": window.quote_start,
                        "quote_end": window.quote_end,
                        "extend": [
                            extend_record(plan, direction, position)  # type: ignore[arg-type]
                            for direction, position in remaining
                        ],
                    },
                )
            )
        for kind, text, location in fetched:
            contexts.append(
                context_source(
                    selection_id=selection_id,
                    candidate_id=window.candidate_id,
                    index=next_index(window.candidate_id),
                    kind=kind,
                    text=text,
                    location=location,
                )
            )
    return SelectedSources(
        sources=(*_attach_notes(quotes, notes), *_mark_shared(contexts, by_id)), notes=tuple(notes)
    )


def _attach_notes(
    quotes: tuple[SourceEvidence, ...], notes: list[dict[str, JsonValue]]
) -> list[SourceEvidence]:
    """경험별 첫 인용에 그 경험의 묶음 기록을 남긴다. 선택 뒤 다른 단계에서도 계획에 전달된다."""
    result, seen = [], set()
    for quote in quotes:
        candidate_id = quote.location["candidate_id"]
        mine = [note for note in notes if note["candidate_id"] == candidate_id]
        if candidate_id not in seen and mine:
            quote = quote.model_copy(update={"location": {**quote.location, NOTES_KEY: mine}})
        seen.add(candidate_id)
        result.append(quote)
    return result


def _span(source: SourceEvidence, originals: dict[str, SourceEvidence]):
    """주변 원문의 원본 기준 (원본, 쪽, 시작, 끝). 위치를 모르면 None."""
    location = source.location
    if "file_source_id" in location:
        start, end, unit = (
            location.get("start_offset"),
            location.get("end_offset"),
            location.get("unit_no"),
        )
        if isinstance(start, int) and isinstance(end, int) and isinstance(unit, int):
            return ("file", str(location.get("file_id"))), unit, start, end
        return None
    original = originals.get(str(location.get("source_ref")))
    if original is None:
        return None
    root, unit, base = _origin(original)
    if unit is None or base is None:
        return None
    return root, unit, base + int(location["start"]), base + int(location["end"])


def _mark_shared(contexts: list[SourceEvidence], originals) -> list[SourceEvidence]:
    """다른 경험의 주변 원문과 같은 원문 구간이 겹치면 shared_with로 표시한다."""
    spans = [_span(item, originals) for item in contexts]
    marked = []
    for index, item in enumerate(contexts):
        mine = spans[index]
        shared = sorted(
            {
                other.location["candidate_id"]
                for other, theirs in zip(contexts, spans, strict=True)
                if mine is not None
                and theirs is not None
                and other.location["candidate_id"] != item.location["candidate_id"]
                and theirs[:2] == mine[:2]
                and theirs[2] < mine[3]
                and theirs[3] > mine[2]
            }
        )
        marked.append(
            item.model_copy(update={"location": {**item.location, "shared_with": shared}})
            if shared
            else item
        )
    return marked
