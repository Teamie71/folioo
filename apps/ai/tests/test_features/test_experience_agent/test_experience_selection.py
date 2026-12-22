"""프로그램 설명: 경험 후보 복수 선택 준비와 제출 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 대기·제출·범위 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
"""

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest

from features.experience_agent.agent.context import ActiveWork, ContextRequest, CurrentActivity
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceCandidate,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.selection.selection import (
    prepare_selection,
    resolve_selection,
    selection_options,
)


@pytest.fixture
def setup_selection():
    now = datetime.now(UTC)
    request = ContextRequest(
        user_id="98",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        message_id=1,
        user_message="정리해줘",
    )
    activity = CurrentActivity(
        user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
    )
    source = SourceEvidence(
        source_id="s", kind="file", text="결제 개선. 검수 자동화.", location={"page": 1}
    )
    candidates = (
        ExperienceCandidate(
            candidate_id="one",
            summary="결제 개선",
            source_refs=("s",),
            source_spans=(CandidateSourceSpan(source_ref="s", start=0, end=5, quote="결제 개선"),),
        ),
        ExperienceCandidate(
            candidate_id="two",
            summary="검수 자동화",
            source_refs=("s",),
            source_spans=(
                CandidateSourceSpan(source_ref="s", start=7, end=13, quote="검수 자동화"),
            ),
        ),
    )
    work = prepare_selection(
        request=request,
        activity=activity,
        candidates=candidates,
        sources=(source,),
        now=now,
        expires_at=now + timedelta(minutes=10),
    )
    return request, activity, source, candidates, work, now


def test_prepare_and_submit_multiple_choices_from_a_new_request(setup_selection):
    request, activity, source, candidates, work, now = setup_selection
    work = ActiveWork.model_validate_json(work.model_dump_json())
    options = selection_options(work, request=request, activity=activity, now=now)
    assert options["candidates"] == [
        {"candidate_id": "one", "summary": "결제 개선"},
        {"candidate_id": "two", "summary": "검수 자동화"},
    ]
    assert "source" not in str(options)
    submitted = SelectionSubmission(
        selection_id=UUID(options["selection_id"]), candidate_ids=("two", "one")
    )
    new_request = request.model_copy(update={"request_id": uuid4(), "message_id": 2})
    selected, completed = resolve_selection(
        work=work,
        submission=submitted,
        request=new_request,
        activity=activity,
        sources=(source,),
        now=now,
    )
    assert selected == candidates
    assert completed.status == "completed" and work.status == "active"
    with pytest.raises(ValueError, match="선택 대기"):
        resolve_selection(
            work=completed,
            submission=submitted,
            request=new_request,
            activity=activity,
            sources=(source,),
            now=now,
        )


@pytest.mark.parametrize(
    "change",
    [
        "user",
        "session",
        "activity",
        "version",
        "expired",
        "unknown",
        "source",
        "tampered",
        "status",
    ],
)
def test_submit_rejects_invalid_scope_state_or_sources(setup_selection, change):
    request, activity, source, _, work, now = setup_selection
    submission = SelectionSubmission(
        selection_id=UUID(
            selection_options(work, request=request, activity=activity, now=now)["selection_id"]
        ),
        candidate_ids=("one",),
    )
    if change == "user":
        request = request.model_copy(update={"user_id": "99"})
    elif change == "session":
        request = request.model_copy(update={"session_id": uuid4()})
    elif change == "activity":
        request = request.model_copy(update={"activity_id": "21"})
    elif change == "version":
        activity = activity.model_copy(update={"activity_version": 4})
    elif change == "expired":
        now = work.expires_at
    elif change == "unknown":
        submission = SelectionSubmission(
            selection_id=submission.selection_id, candidate_ids=("other",)
        )
    elif change == "source":
        source = source.model_copy(update={"text": "변경된 원문"})
    elif change == "tampered":
        work = work.model_copy(update={"request_id": uuid4()})
    elif change == "status":
        work = work.model_copy(update={"status": "cancelled"})
    with pytest.raises(ValueError):
        resolve_selection(
            work=work,
            submission=submission,
            request=request,
            activity=activity,
            sources=(source,),
            now=now,
        )


def test_prepare_requires_verified_spans_and_future_expiry(setup_selection):
    request, activity, source, candidates, _, now = setup_selection
    no_spans = candidates[0].model_copy(update={"source_spans": ()})
    with pytest.raises(ValueError, match="원문 구간"):
        prepare_selection(
            request=request,
            activity=activity,
            candidates=(no_spans,),
            sources=(source,),
            now=now,
            expires_at=now + timedelta(minutes=1),
        )
    with pytest.raises(ValueError, match="만료"):
        prepare_selection(
            request=request,
            activity=activity,
            candidates=candidates,
            sources=(source,),
            now=now,
            expires_at=now,
        )


def test_options_do_not_expose_other_users_or_expired_selections(setup_selection):
    request, activity, _, _, work, now = setup_selection
    with pytest.raises(ValueError):
        selection_options(
            work, request=request.model_copy(update={"user_id": "99"}), activity=activity, now=now
        )
    with pytest.raises(ValueError):
        selection_options(work, request=request, activity=activity, now=work.expires_at)
