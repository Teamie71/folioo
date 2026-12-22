"""프로그램 설명: 선택된 경험에 연결된 원문 구간 준비

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 복수 선택의 원문 구간과 출처 연결 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/selected_evidence.py`에서 `tools/experience_organize/evidence.py`로 이동 [FO-252] |

인증·파일 현재 접근 권한 검사와 실제 에이전트 재개는 호출자가 담당한다.
"""

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)


def selected_evidence(
    *,
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...],
) -> tuple[SourceEvidence, ...]:
    """검증된 선택 후보의 인용 구간만 새 참조와 원래 위치로 반환한다."""
    if submission.selection_id != selection.selection_id:
        raise ValueError("선택 ID가 일치하지 않습니다.")
    selection.validate_sources(sources)
    selected = set(submission.candidate_ids)
    if selected - {candidate.candidate_id for candidate in selection.candidates}:
        raise ValueError("이번 선택에 없는 후보가 포함됐습니다.")
    originals = {source.source_id: source for source in sources}
    evidence = []
    for candidate in selection.candidates:
        if candidate.candidate_id not in selected:
            continue
        if not candidate.source_spans:
            raise ValueError("선택 후보에는 확인한 원문 구간이 필요합니다.")
        for span in candidate.source_spans:
            original = originals[span.source_ref]
            evidence.append(
                SourceEvidence(
                    source_id=f"selection:{selection.selection_id}:{len(evidence) + 1}",
                    kind=original.kind,
                    text=original.text[span.start : span.end],
                    location={
                        "source_ref": span.source_ref,
                        "source_location": original.location,
                        "start": span.start,
                        "end": span.end,
                        "selection_id": str(selection.selection_id),
                        "candidate_id": candidate.candidate_id,
                    },
                )
            )
    return tuple(evidence)
