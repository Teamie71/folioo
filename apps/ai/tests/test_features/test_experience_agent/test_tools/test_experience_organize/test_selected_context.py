"""프로그램 설명: 선택 경험 주변 원문과 미확인 범위 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 경험 주변 구간·후보 경계·이어 읽기 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 함께 선택한 후보 문장 분리, 예산 밖 인용 경계 검사 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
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
from features.experience_agent.tools.experience_organize.sources.context import (
    extend_selected_context,
    selected_context,
    selection_boundary_issues,
)


def candidate(cid, source, start, end):
    return ExperienceCandidate(
        candidate_id=cid,
        summary=source.text[start:end],
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(
                source_ref=source.source_id, start=start, end=end, quote=source.text[start:end]
            ),
        ),
    )


def selection(candidates):
    return ExperienceSelection(
        selection_id=uuid4(),
        user_id="98",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        activity_version=3,
        candidates=tuple(candidates),
    )


def test_context_keeps_quote_and_original_location_without_selected_fact_claim():
    source = SourceEvidence(
        source_id="m",
        kind="message",
        text="결제 오류를 해결했다. 검수 자동화로 2시간을 줄였다.",
        location={"message_id": 1},
    )
    chosen = candidate("two", source, 13, 19)
    other = candidate("one", source, 0, 5)
    value = selection([other, chosen])
    result = selected_context(
        selection=value,
        submission=SelectionSubmission(selection_id=value.selection_id, candidate_ids=("two",)),
        sources=(source,),
    )
    window = result.windows[0]
    assert window.text == source.text[window.start : window.end]
    assert source.text[window.quote_start : window.quote_end] == chosen.source_spans[0].quote
    assert "결제 오류" not in window.text and window.before_blocked
    assert window.source_location == {"message_id": 1}
    assert result.issues == () and result.next_index is None


def test_overlapping_candidate_spans_are_reported_not_mixed():
    source = SourceEvidence(
        source_id="m", kind="message", text="결제 오류", location={"message_id": 1}
    )
    value = selection([candidate("one", source, 0, 5), candidate("two", source, 3, 5)])
    result = selected_context(
        selection=value,
        submission=SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one",)),
        sources=(source,),
    )
    assert result.windows == () and result.issues[0].reason == "overlapping_candidate"


def test_same_file_different_source_chunks_respect_unselected_boundary():
    source = SourceEvidence(
        source_id="chunk-a",
        kind="file",
        text="0123456789",
        location={"file_id": "f", "unit_no": 1, "start_offset": 0, "end_offset": 10},
    )
    other_source = SourceEvidence(
        source_id="chunk-b",
        kind="file",
        text="3456",
        location={"file_id": "f", "unit_no": 1, "start_offset": 3, "end_offset": 7},
    )
    value = selection([candidate("chosen", source, 6, 8), candidate("other", other_source, 1, 3)])
    result = selected_context(
        selection=value,
        submission=SelectionSubmission(selection_id=value.selection_id, candidate_ids=("chosen",)),
        sources=(source, other_source),
    )
    assert result.windows[0].text == "6789" and result.windows[0].before_blocked
    assert result.windows[0].source_may_be_partial


def test_unknown_positions_for_same_file_require_clarification():
    source = SourceEvidence(source_id="a", kind="file", text="abc", location={"file_id": "f"})
    other = SourceEvidence(source_id="b", kind="file", text="xyz", location={"file_id": "f"})
    value = selection([candidate("one", source, 0, 1), candidate("two", other, 0, 1)])
    result = selected_context(
        selection=value,
        submission=SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one",)),
        sources=(source, other),
    )
    assert result.windows == () and result.issues[0].reason == "source_position_unknown"


def test_budget_reports_next_index_without_cutting_a_quote():
    source = SourceEvidence(source_id="m", kind="message", text="A B", location={"message_id": 1})
    value = selection([candidate("one", source, 0, 1), candidate("two", source, 2, 3)])
    submission = SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one", "two"))
    first = selected_context(
        selection=value, submission=submission, sources=(source,), radius_chars=0, max_total_chars=1
    )
    assert [item.text for item in first.windows] == ["A"] and first.next_index == 1
    second = selected_context(
        selection=value,
        submission=submission,
        sources=(source,),
        radius_chars=0,
        max_total_chars=1,
        start_index=first.next_index,
    )
    assert [item.text for item in second.windows] == ["B"] and second.next_index is None
    with pytest.raises(ValueError):
        selected_context(selection=value, submission=submission, sources=(source,), start_index=3)


def test_quote_larger_than_budget_reports_failure():
    source = SourceEvidence(
        source_id="m", kind="message", text="긴 인용", location={"message_id": 1}
    )
    value = selection([candidate("one", source, 0, 4)])
    result = selected_context(
        selection=value,
        submission=SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one",)),
        sources=(source,),
        max_total_chars=1,
    )
    assert result.windows == () and result.issues[0].reason == "context_budget_exceeded"


def test_extend_context_reads_adjacent_text_and_stops_at_other_candidate():
    source = SourceEvidence(
        source_id="m", kind="message", text="0123456789ABCDEFGHIJ", location={"message_id": 1}
    )
    value = selection([candidate("other", source, 2, 4), candidate("one", source, 10, 12)])
    submission = SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one",))
    args = dict(
        selection=value,
        submission=submission,
        sources=(source,),
        candidate_id="one",
        source_ref="m",
        quote_start=10,
        quote_end=12,
    )
    before = extend_selected_context(**args, direction="before", from_offset=8, max_chars=3)
    assert (before.text, before.start, before.end, before.next_offset) == ("567", 5, 8, 5)
    last = extend_selected_context(
        **args, direction="before", from_offset=before.next_offset, max_chars=3
    )
    assert last.text == "4" and last.next_offset is None and last.blocked_by_other
    after = extend_selected_context(**args, direction="after", from_offset=14, max_chars=3)
    assert (after.text, after.start, after.end, after.next_offset) == ("EFG", 14, 17, 17)
    with pytest.raises(ValueError):
        extend_selected_context(**args, direction="before", from_offset=3)
    with pytest.raises(ValueError):
        extend_selected_context(
            **{**args, "candidate_id": "other"}, direction="after", from_offset=4
        )


def test_windows_of_selected_candidates_do_not_include_each_other():
    source = SourceEvidence(
        source_id="m",
        kind="message",
        text="결제 오류를 해결했다. 검수 자동화로 2시간을 줄였다.",
        location={"message_id": 1},
    )
    value = selection([candidate("one", source, 0, 5), candidate("two", source, 13, 19)])
    submission = SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one", "two"))
    result = selected_context(selection=value, submission=submission, sources=(source,))
    texts = {item.candidate_id: item.text for item in result.windows}
    assert "검수 자동화" not in texts["one"] and texts["one"].startswith("결제 오류")
    assert "결제 오류" not in texts["two"] and "검수 자동화" in texts["two"]
    after = extend_selected_context(
        selection=value,
        submission=submission,
        sources=(source,),
        candidate_id="one",
        source_ref="m",
        quote_start=0,
        quote_end=5,
        direction="after",
        from_offset=5,
    )
    assert "검수" not in after.text and after.blocked_by_other


def test_overlap_between_selected_candidates_is_not_a_failure():
    source = SourceEvidence(
        source_id="m", kind="message", text="결제 오류", location={"message_id": 1}
    )
    value = selection([candidate("one", source, 0, 5), candidate("two", source, 3, 5)])
    submission = SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one", "two"))
    assert (
        selection_boundary_issues(selection=value, submission=submission, sources=(source,)) == ()
    )
    result = selected_context(selection=value, submission=submission, sources=(source,))
    assert [item.text for item in result.windows] == ["결제 오류", "결제 오류"]


def test_boundary_check_covers_quotes_beyond_context_budget():
    sources = tuple(
        SourceEvidence(
            source_id=f"m{i}", kind="message", text="가" * 2000, location={"message_id": i}
        )
        for i in range(3)
    )
    chosen = [candidate(f"a{i}", sources[i], 500, 510) for i in range(3)]
    value = selection([*chosen, candidate("x", sources[2], 505, 520)])
    submission = SelectionSubmission(
        selection_id=value.selection_id, candidate_ids=("a0", "a1", "a2")
    )
    page = selected_context(
        selection=value, submission=submission, sources=sources, max_total_chars=1000
    )
    assert page.next_index is not None and page.issues == ()
    issues = selection_boundary_issues(selection=value, submission=submission, sources=sources)
    assert [(item.candidate_id, item.reason) for item in issues] == [
        ("a2", "overlapping_candidate")
    ]
