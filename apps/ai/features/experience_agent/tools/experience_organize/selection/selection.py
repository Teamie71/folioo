"""프로그램 설명: 경험 복수 선택 대기 정보 생성과 선택 결과 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 경험 복수 선택 대기 정보와 제출 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/experience_selection.py`에서 `tools/experience_organize/selection.py`로 이동 [FO-252] |

상태 저장·원자적 중복 제출 차단·SSE 전송은 호출자가 담당한다.
"""

from datetime import datetime
from uuid import uuid4

from features.experience_agent.agent.context import ActiveWork, ContextRequest, CurrentActivity
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceCandidate,
    ExperienceSelection,
    SelectionSubmission,
)


def prepare_selection(
    *,
    request: ContextRequest,
    activity: CurrentActivity,
    candidates: tuple[ExperienceCandidate, ...],
    sources: tuple[SourceEvidence, ...],
    now: datetime,
    expires_at: datetime,
) -> ActiveWork:
    """서버 문맥과 원문을 검증하고 선택 대기 상태를 만든다."""
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("현재 시각에는 시간대가 필요합니다.")
    if expires_at.tzinfo is None or expires_at.utcoffset() is None or expires_at <= now:
        raise ValueError("선택 만료 시각은 현재보다 이후여야 합니다.")
    if (request.user_id, request.activity_id) != (activity.user_id, activity.activity_id):
        raise ValueError("현재 요청과 활동 소속이 일치하지 않습니다.")
    if any(not candidate.source_spans for candidate in candidates):
        raise ValueError("선택 후보에는 원문 구간이 필요합니다.")
    selection = ExperienceSelection(
        selection_id=uuid4(),
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        activity_version=activity.activity_version,
        expires_at=expires_at,
        candidates=candidates,
    )
    selection.validate_sources(sources)
    return ActiveWork(
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        activity_version=activity.activity_version,
        kind="selection",
        status="active",
        expires_at=expires_at,
        payload=selection.model_dump(mode="json"),
    )


def selection_options(
    work: ActiveWork, *, request: ContextRequest, activity: CurrentActivity, now: datetime
) -> dict:
    """화면에 필요한 선택 식별자와 후보 요약만 반환한다."""
    if work.kind != "selection" or work.status != "active":
        raise ValueError("유효한 선택 대기 상태가 아닙니다.")
    selection = _selection_from_work(work)
    _check_scope(work, request, activity, now)
    return {
        "selection_id": str(selection.selection_id),
        "candidates": [
            {"candidate_id": candidate.candidate_id, "summary": candidate.summary}
            for candidate in selection.candidates
        ],
    }


def _selection_from_work(work: ActiveWork) -> ExperienceSelection:
    selection = ExperienceSelection.model_validate(work.payload)
    if any(not candidate.source_spans for candidate in selection.candidates):
        raise ValueError("선택 후보에는 원문 구간이 필요합니다.")
    if (
        selection.user_id != work.user_id
        or selection.session_id != work.session_id
        or selection.activity_id != work.activity_id
        or selection.request_id != work.request_id
        or selection.activity_version != work.activity_version
        or selection.expires_at != work.expires_at
    ):
        raise ValueError("선택 정보와 대기 상태가 일치하지 않습니다.")
    return selection


def _check_scope(
    work: ActiveWork, request: ContextRequest, activity: CurrentActivity, now: datetime
) -> None:
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("현재 시각에는 시간대가 필요합니다.")
    if (request.user_id, request.session_id, request.activity_id) != (
        work.user_id,
        work.session_id,
        work.activity_id,
    ) or (activity.user_id, activity.activity_id, activity.activity_version) != (
        work.user_id,
        work.activity_id,
        work.activity_version,
    ):
        raise ValueError("선택의 사용자·세션·활동 범위 또는 버전이 일치하지 않습니다.")
    if work.expires_at is None or now >= work.expires_at:
        raise ValueError("선택이 만료됐거나 만료 시각이 없습니다.")


def resolve_selection(
    *,
    work: ActiveWork,
    submission: SelectionSubmission,
    request: ContextRequest,
    activity: CurrentActivity,
    sources: tuple[SourceEvidence, ...],
    now: datetime,
) -> tuple[tuple[ExperienceCandidate, ...], ActiveWork]:
    """새 요청의 인증 범위와 저장된 원문을 확인하고 선택 완료 상태를 반환한다."""
    if work.kind != "selection" or work.status != "active":
        raise ValueError("유효한 선택 대기 상태가 아닙니다.")
    selection = _selection_from_work(work)
    _check_scope(work, request, activity, now)
    selection.validate_sources(sources)
    # 제출은 새 턴이므로 새 request_id가 아니라 서버에 저장된 원래 요청 ID와 대조한다.
    origin_request = request.model_copy(update={"request_id": work.request_id})
    selected = selection.resolve(submission, request=origin_request, activity=activity, now=now)
    return selected, work.model_copy(update={"status": "completed"})
