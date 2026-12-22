"""프로그램 설명: 경험 복수 선택 공개 이벤트와 제출 데이터 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 이벤트 공개 정보·제출 형식 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
"""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceCandidate,
)
from features.experience_agent.tools.experience_organize.selection.selection import (
    prepare_selection,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
    parse_selection_submission,
    selection_required_event,
)


def test_public_event_and_submission_round_trip():
    now = datetime.now(UTC)
    request = ContextRequest(
        user_id="98",
        activity_id="20",
        session_id=uuid4(),
        request_id=uuid4(),
        message_id=1,
        user_message="정리",
    )
    activity = CurrentActivity(
        user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
    )
    source = SourceEvidence(
        source_id="secret-source", kind="file", text="결제 개선", location={"private": "secret"}
    )
    candidate = ExperienceCandidate(
        candidate_id="one",
        summary="결제 개선",
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(source_ref=source.source_id, start=0, end=5, quote=source.text),
        ),
    )
    work = prepare_selection(
        request=request,
        activity=activity,
        candidates=(candidate,),
        sources=(source,),
        now=now,
        expires_at=now + timedelta(minutes=5),
    )
    event = selection_required_event(work, request=request, activity=activity, now=now)
    wire = event.model_dump(mode="json")
    assert wire == {
        "type": "experience_selection_required",
        "request_id": str(request.request_id),
        "activity_id": "20",
        "activity_name": "인턴",
        "selection_id": str(event.selection_id),
        "expires_at": event.expires_at.isoformat().replace("+00:00", "Z"),
        "candidates": [{"candidate_id": "one", "summary": "결제 개선"}],
    }
    assert "secret" not in str(wire) and "user_id" not in wire
    assert SelectionRequiredEvent.model_validate(wire) == event
    submission = parse_selection_submission(
        {"selection_id": wire["selection_id"], "candidate_ids": ["one"]}
    )
    assert submission.selection_id == event.selection_id and submission.candidate_ids == ("one",)
    with pytest.raises(ValueError):
        selection_required_event(
            work, request=request.model_copy(update={"user_id": "99"}), activity=activity, now=now
        )
    with pytest.raises(ValueError):
        selection_required_event(work, request=request, activity=activity, now=work.expires_at)


@pytest.mark.parametrize("candidate_ids", [[], ["one", "one"], [""]])
def test_bad_submission_is_rejected(candidate_ids):
    with pytest.raises(ValidationError):
        parse_selection_submission({"selection_id": str(uuid4()), "candidate_ids": candidate_ids})


def test_submission_cannot_supply_auth_or_extra_fields():
    with pytest.raises(ValidationError):
        parse_selection_submission(
            {"selection_id": str(uuid4()), "candidate_ids": ["one"], "user_id": "98"}
        )


def test_submission_normalizes_surrounding_whitespace():
    submission = parse_selection_submission(
        {"selection_id": str(uuid4()), "candidate_ids": [" one "]}
    )
    assert submission.candidate_ids == ("one",)
