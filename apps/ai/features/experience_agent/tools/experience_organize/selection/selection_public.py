"""프로그램 설명: 경험 복수 선택의 프론트 공개 데이터 계약

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 요청 이벤트와 제출 데이터 계약 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/experience_selection_public.py`에서 `tools/experience_organize/selection_public.py`로 이동 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 결과(후보 전체·고른 경험·시간 만료 자동 선택) 공개 형식 [FO-252] |

SSE 전송과 HTTP 엔드포인트를 활성화하지 않는다.
"""

from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, model_validator

from features.experience_agent.agent.context import (
    ActiveWork,
    ContextRequest,
    CurrentActivity,
    DecimalId,
)
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.selection.selection import (
    _selection_from_work,
    selection_options,
)

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class SelectionOption(BaseModel):
    """사용자 화면에 표시할 후보 ID와 한 줄 요약."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    candidate_id: NonBlank
    summary: NonBlank


class SelectionRequiredEvent(BaseModel):
    """SSE와 재조회가 공유할 선택 요청 공개 형식."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    type: Literal["experience_selection_required"] = "experience_selection_required"
    request_id: UUID
    activity_id: DecimalId
    activity_name: NonBlank
    selection_id: UUID
    expires_at: AwareDatetime
    candidates: tuple[SelectionOption, ...] = Field(min_length=1)
    notices: tuple[str, ...] = Field(default=(), exclude_if=lambda value: not value)

    @model_validator(mode="after")
    def unique_candidates(self) -> Self:
        ids = [option.candidate_id for option in self.candidates]
        if len(ids) != len(set(ids)):
            raise ValueError("선택 후보 ID는 유일해야 합니다.")
        return self


class SelectionResult(BaseModel):
    """선택이 끝난 뒤 대화 기록에 보여줄 후보 전체와 고른 경험."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    selection_id: UUID
    candidates: tuple[SelectionOption, ...] = Field(min_length=1)
    selected_candidate_ids: tuple[NonBlank, ...] = Field(min_length=1)
    auto_selected: bool = Field(
        False, description="선택 시간이 지나 모든 경험을 자동으로 고른 경우 true"
    )


def selection_result(
    selection: ExperienceSelection, submission: SelectionSubmission, *, auto: bool
) -> SelectionResult:
    """원문을 빼고 후보 요약과 고른 ID만 남긴다."""
    return SelectionResult(
        selection_id=selection.selection_id,
        candidates=tuple(
            SelectionOption(candidate_id=c.candidate_id, summary=c.summary)
            for c in selection.candidates
        ),
        selected_candidate_ids=submission.candidate_ids,
        auto_selected=auto,
    )


def selection_required_event(
    work: ActiveWork, *, request: ContextRequest, activity: CurrentActivity, now: datetime
) -> SelectionRequiredEvent:
    """인가된 대기 상태에서 원문과 내부 정보를 제외한 공개 이벤트를 만든다."""
    options = selection_options(work, request=request, activity=activity, now=now)
    return SelectionRequiredEvent(
        request_id=work.request_id,
        activity_id=work.activity_id,
        activity_name=activity.name,
        expires_at=work.expires_at,
        notices=_selection_from_work(work).notices,
        **options,
    )


def parse_selection_submission(payload: object) -> SelectionSubmission:
    """클라이언트 선택 입력을 내부의 엄격한 제출 계약으로 검증한다."""
    return SelectionSubmission.model_validate(payload)
