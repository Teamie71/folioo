"""프로그램 설명: 경험 복수 선택의 원문 구간 연결 검증

작성자: 최진혁
최초 작성일: 2026.12.20
"""

from uuid import uuid4

import pytest

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceCandidate,
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.sources.evidence import selected_evidence


def test_only_selected_candidate_spans_are_returned_with_original_location():
    selection_id = uuid4()
    source = SourceEvidence(
        source_id="file:1", kind="file", text="결제 개선. 검수 자동화.", location={"page": 3}
    )
    one = ExperienceCandidate(
        candidate_id="one",
        summary="결제 개선",
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(
                source_ref=source.source_id,
                start=0,
                end=5,
                quote="결제 개선",
                inferred_from="action",
            ),
        ),
    )
    two = ExperienceCandidate(
        candidate_id="two",
        summary="검수 자동화",
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(source_ref=source.source_id, start=7, end=13, quote="검수 자동화"),
        ),
    )
    selection = ExperienceSelection(
        selection_id=selection_id,
        user_id="98",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        activity_version=3,
        candidates=(one, two),
    )
    submitted = SelectionSubmission(selection_id=selection_id, candidate_ids=("two",))
    result = selected_evidence(selection=selection, submission=submitted, sources=(source,))
    assert len(result) == 1 and result[0].text == "검수 자동화"
    assert result[0].location == {
        "source_ref": "file:1",
        "source_location": {"page": 3},
        "start": 7,
        "end": 13,
        "selection_id": str(selection_id),
        "candidate_id": "two",
    }
    assert "결제" not in result[0].text
    both = selected_evidence(
        selection=selection,
        submission=SelectionSubmission(selection_id=selection_id, candidate_ids=("two", "one")),
        sources=(source,),
    )
    assert [item.text for item in both] == ["결제 개선", "검수 자동화"]
    assert both[0].source_id != both[1].source_id
    # 모호한 인용에만 판단 단서가 붙는다.
    assert [item.location.get("inferred_from") for item in both] == ["action", None]
    with pytest.raises(ValueError):
        selected_evidence(
            selection=selection,
            submission=SelectionSubmission(selection_id=uuid4(), candidate_ids=("two",)),
            sources=(source,),
        )
    with pytest.raises(ValueError):
        selected_evidence(
            selection=selection,
            submission=SelectionSubmission(selection_id=selection_id, candidate_ids=("other",)),
            sources=(source,),
        )
    with pytest.raises(ValueError):
        selected_evidence(
            selection=selection,
            submission=submitted,
            sources=(source.model_copy(update={"text": "변경된 내용"}),),
        )
