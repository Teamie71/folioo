"""프로그램 설명: 경험 후보·선택·변경 계획을 주고받는 형식

형식과 기본 검사만 정의한다. 인증된 요청과 현재 활동은 호출한 쪽이 전달한다.

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2027.01.02

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 넣지 않은 사실 목록 추가 [FO-256] |
| 2027.01.02 | 이상우 | 경험 여부가 모호한 인용에만 판단 단서 보존 [FO-293] |
"""

from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    StringConstraints,
    field_validator,
    model_validator,
)

from features.experience_agent.agent.context import ContextRequest, CurrentActivity, DecimalId
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.integrations.contracts import (
    CommitAddItem,
    CommitUpdateItem,
    ExplicitRequest,
)

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class _FrozenDict(dict):
    """JSON 객체를 직렬화할 수 있는 읽기 전용 사본으로 보관한다."""

    def _blocked(self, *args, **kwargs):
        raise TypeError("검증된 JSON 객체는 변경할 수 없습니다.")

    __setitem__ = __delitem__ = clear = pop = popitem = setdefault = update = __ior__ = _blocked

    def __deepcopy__(self, memo):
        return self


class _FrozenList(list):
    """JSON 배열을 직렬화할 수 있는 읽기 전용 사본으로 보관한다."""

    def _blocked(self, *args, **kwargs):
        raise TypeError("검증된 JSON 배열은 변경할 수 없습니다.")

    __setitem__ = __delitem__ = __iadd__ = __imul__ = _blocked
    append = clear = extend = insert = pop = remove = reverse = sort = _blocked

    def __deepcopy__(self, memo):
        return self


def _freeze_json(value):
    """중첩 객체와 배열을 재귀적으로 읽기 전용 사본으로 만든다."""
    if isinstance(value, dict):
        return _FrozenDict({key: _freeze_json(item) for key, item in value.items()})
    if isinstance(value, list):
        return _FrozenList(_freeze_json(item) for item in value)
    return value


class _FrozenExplicitRequest(ExplicitRequest):
    model_config = ConfigDict(extra="forbid", frozen=True)


class _FrozenAddItem(CommitAddItem):
    model_config = ConfigDict(extra="forbid", frozen=True)
    explicit_request: _FrozenExplicitRequest | None = Field(
        default=None, exclude_if=lambda value: value is None
    )


class _FrozenUpdateItem(CommitUpdateItem):
    model_config = ConfigDict(extra="forbid", frozen=True)
    explicit_request: _FrozenExplicitRequest | None = Field(
        default=None, exclude_if=lambda value: value is None
    )


Change = Annotated[_FrozenAddItem | _FrozenUpdateItem, Field(discriminator="action")]


def _unique(values: tuple[str, ...], name: str) -> None:
    """식별자 목록의 공백·중복을 거절한다."""
    if any(not value.strip() or value != value.strip() for value in values) or len(values) != len(
        set(values)
    ):
        raise ValueError(f"{name}은 공백 없이 유일해야 합니다.")


class _Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


# 명확한 경험은 단서를 표시하지 않는다. 사용자에게 모델의 임의 설명을 전송하지 않는다.
ExperienceClue = Literal["action", "outcome", "learning", "activity"]


class CandidateSourceSpan(_Contract):
    """하나의 경험을 뒷받침하는 원문 출처의 반열린 글자 범위."""

    source_ref: NonBlank
    start: int = Field(ge=0, strict=True)
    end: int = Field(gt=0, strict=True)
    quote: str = Field(min_length=1)
    inferred_from: ExperienceClue | None = None

    @model_validator(mode="after")
    def valid_span(self) -> Self:
        if self.end <= self.start or not self.quote.strip():
            raise ValueError("원문 범위와 인용이 올바르지 않습니다.")
        return self


class ExperienceCandidate(_Contract):
    """경험 후보의 표시 요약과 실제 원문 참조."""

    candidate_id: NonBlank
    summary: NonBlank
    source_refs: tuple[NonBlank, ...] = Field(min_length=1)
    source_spans: tuple[CandidateSourceSpan, ...] = ()

    @model_validator(mode="after")
    def unique_sources(self) -> Self:
        _unique(self.source_refs, "후보 출처")
        if self.source_spans and set(self.source_refs) != {
            span.source_ref for span in self.source_spans
        }:
            raise ValueError("후보의 출처와 원문 구간이 일치하지 않습니다.")
        spans = [(span.source_ref, span.start, span.end) for span in self.source_spans]
        if len(spans) != len(set(spans)):
            raise ValueError("후보의 원문 구간이 중복됩니다.")
        return self


class SelectionSubmission(_Contract):
    """선택 결과. 소속은 이 입력이 아닌 인증된 서버 문맥에서 확인한다."""

    selection_id: UUID
    candidate_ids: tuple[NonBlank, ...] = Field(min_length=1)

    @model_validator(mode="after")
    def unique_candidates(self) -> Self:
        _unique(self.candidate_ids, "선택 후보")
        return self


class ExperienceSelection(_Contract):
    """특정 요청·활동 버전에 묶인 선택 대기 정보."""

    selection_id: UUID
    user_id: DecimalId
    session_id: UUID
    activity_id: DecimalId
    request_id: UUID
    activity_version: int = Field(ge=0, strict=True)
    expires_at: AwareDatetime | None = None
    candidates: tuple[ExperienceCandidate, ...] = Field(min_length=1)
    notices: tuple[str, ...] = Field(default=(), exclude_if=lambda value: not value)

    @model_validator(mode="after")
    def unique_candidates(self) -> Self:
        _unique(tuple(candidate.candidate_id for candidate in self.candidates), "후보 ID")
        return self

    def validate_sources(self, sources: tuple[SourceEvidence, ...]) -> None:
        """요청에서 확보한 원문만 후보의 출처로 허용한다."""
        ids = [source.source_id for source in sources]
        _unique(tuple(ids), "원문 출처 ID")
        known = set(ids)
        if any(set(candidate.source_refs) - known for candidate in self.candidates):
            raise ValueError("확보하지 않은 원문은 후보 출처로 사용할 수 없습니다.")
        sources_by_id = {source.source_id: source for source in sources}
        for candidate in self.candidates:
            for span in candidate.source_spans:
                source = sources_by_id[span.source_ref]
                if span.end > len(source.text) or source.text[span.start : span.end] != span.quote:
                    raise ValueError("후보의 인용이 원문 구간과 일치하지 않습니다.")

    def resolve(
        self,
        submission: SelectionSubmission,
        *,
        request: ContextRequest,
        activity: CurrentActivity,
        now: datetime,
    ) -> tuple[ExperienceCandidate, ...]:
        """인증 범위·활동 버전·만료·후보를 확인하고 후보 순서대로 반환한다."""
        if now.tzinfo is None or now.utcoffset() is None:
            raise ValueError("현재 시각에는 시간대가 필요합니다.")
        if (self.user_id, self.session_id, self.activity_id, self.request_id) != (
            request.user_id,
            request.session_id,
            request.activity_id,
            request.request_id,
        ) or (activity.user_id, activity.activity_id, activity.activity_version) != (
            self.user_id,
            self.activity_id,
            self.activity_version,
        ):
            raise ValueError("선택의 요청·활동 범위 또는 버전이 일치하지 않습니다.")
        if self.expires_at is not None and now >= self.expires_at:
            raise ValueError("선택이 만료됐습니다.")
        if submission.selection_id != self.selection_id:
            raise ValueError("선택 ID가 일치하지 않습니다.")
        selected = set(submission.candidate_ids)
        if selected - {candidate.candidate_id for candidate in self.candidates}:
            raise ValueError("이번 선택에 없는 후보가 포함됐습니다.")
        return tuple(
            candidate for candidate in self.candidates if candidate.candidate_id in selected
        )


class PlannedItem(_Contract):
    """백엔드 저장 형식의 추가·수정 계획과 근거. 실제 저장 결과는 아니다."""

    change: Change
    candidate_ids: tuple[NonBlank, ...] = Field(min_length=1)
    source_refs: tuple[NonBlank, ...] = Field(min_length=1)

    @field_validator("change", mode="before")
    @classmethod
    def copy_existing_change(cls, value):
        """기존 백엔드 자료형도 새로운 불변 자료형으로 다시 검사한다."""
        return value.model_dump() if isinstance(value, (CommitAddItem, CommitUpdateItem)) else value

    @model_validator(mode="after")
    def unique_refs(self) -> Self:
        _unique(self.candidate_ids, "계획 후보")
        _unique(self.source_refs, "계획 출처")
        # 기본 카테고리와 템플릿 칸(예: 요약 원문이 없는 앵커)은 내용 없이 만들 수 있다.
        structural = isinstance(self.change, CommitAddItem) and (
            self.change.section_kind is not None or self.change.slot_id is not None
        )
        if not structural and (not self.change.content or not self.change.content.strip()):
            raise ValueError("변경 계획에는 내용이 필요합니다.")
        return self


class SkippedCandidate(_Contract):
    candidate_id: NonBlank
    reason: NonBlank


class SourceCoverage(_Contract):
    """원문 또는 읽지 못한 위치의 확인 상태. 실패 위치는 출처 ID가 없을 수 있다."""

    candidate_id: NonBlank
    source_ref: NonBlank | None = None
    location: dict[str, JsonValue]
    status: Literal["confirmed", "unconfirmed", "failed"]
    reason: NonBlank | None = None

    @field_validator("location")
    @classmethod
    def freeze_location(cls, value):
        return _freeze_json(value)

    @model_validator(mode="after")
    def validate_coverage(self) -> Self:
        if not self.location:
            raise ValueError("확인 범위에는 원문 위치가 필요합니다.")
        if self.status == "confirmed" and self.source_ref is None:
            raise ValueError("확인한 원문에는 출처가 필요합니다.")
        if self.status != "confirmed" and self.reason is None:
            raise ValueError("미확인·실패 범위에는 이유가 필요합니다.")
        return self


class PlanFollowup(_Contract):
    reason: NonBlank
    source_refs: tuple[NonBlank, ...] = ()
    question: NonBlank | None = None
    ranges: tuple[dict[str, JsonValue], ...] = ()

    @field_validator("ranges")
    @classmethod
    def freeze_ranges(cls, value):
        return tuple(_freeze_json(item) for item in value)

    @model_validator(mode="after")
    def unique_sources(self) -> Self:
        _unique(self.source_refs, "추가 확인 출처")
        if any(not item for item in self.ranges):
            raise ValueError("추가 조회 범위는 비어 있을 수 없습니다.")
        return self


class ExperiencePlan(_Contract):
    """선택 경험에 대한 저장 전 결과와 확인 범위."""

    status: Literal["planned", "no_change", "needs_source", "needs_clarification", "failed"]
    selected_candidate_ids: tuple[NonBlank, ...] = Field(min_length=1)
    items: tuple[PlannedItem, ...] = ()
    skipped: tuple[SkippedCandidate, ...] = ()
    coverage: tuple[SourceCoverage, ...] = ()
    # 원문과 표현이 많이 달라 넣지 않은 사실. 빠졌다는 것을 사용자에게 알리는 데 쓴다.
    left_out: tuple[str, ...] = ()
    followup: PlanFollowup | None = None

    @model_validator(mode="after")
    def validate_plan(self) -> Self:
        _unique(self.selected_candidate_ids, "선택 후보")
        selected = set(self.selected_candidate_ids)
        _unique(tuple(item.change.item_id for item in self.items), "변경 작업 ID")
        _unique(tuple(item.candidate_id for item in self.skipped), "미처리 후보")
        if any(set(item.candidate_ids) - selected for item in self.items):
            raise ValueError("선택하지 않은 후보를 변경안에 포함할 수 없습니다.")
        if any(item.candidate_id not in selected for item in (*self.skipped, *self.coverage)):
            raise ValueError("선택하지 않은 후보의 처리 상태를 포함할 수 없습니다.")
        if self.status == "planned" and not self.items:
            raise ValueError("planned에는 변경안이 필요합니다.")
        if self.status == "no_change" and self.items:
            raise ValueError("no_change에는 변경안을 둘 수 없습니다.")
        if self.status == "no_change" and any(
            entry.status != "confirmed" for entry in self.coverage
        ):
            raise ValueError("확인하지 못한 원문이 있으면 no_change로 확정할 수 없습니다.")
        represented = {cid for item in self.items for cid in item.candidate_ids} | {
            item.candidate_id for item in self.skipped
        }
        if self.status in ("planned", "no_change") and selected - represented:
            raise ValueError("선택한 모든 후보에 변경안 또는 미처리 사유가 필요합니다.")
        if self.status in ("planned", "no_change") and selected - {
            item.candidate_id for item in self.coverage
        }:
            raise ValueError("선택한 모든 후보의 원문 확인 범위가 필요합니다.")
        if (
            self.status in ("needs_source", "needs_clarification", "failed")
            and self.followup is None
        ):
            raise ValueError("추가 확인이나 실패에는 사유가 필요합니다.")
        if (
            self.status == "needs_source"
            and self.followup
            and not (self.followup.source_refs or self.followup.ranges)
        ):
            raise ValueError("원문 추가 조회 대상이 필요합니다.")
        if self.status == "needs_clarification" and self.followup and not self.followup.question:
            raise ValueError("사용자 확인 질문이 필요합니다.")
        return self

    def validate_evidence(
        self, candidates: tuple[ExperienceCandidate, ...], sources: tuple[SourceEvidence, ...]
    ) -> None:
        """서버가 확인한 선택 후보·원문과 계획·범위의 출처를 대조한다."""
        ids = tuple(candidate.candidate_id for candidate in candidates)
        _unique(ids, "후보 ID")
        known_candidates = {candidate.candidate_id: candidate for candidate in candidates}
        selected = set(self.selected_candidate_ids)
        if selected != set(known_candidates):
            raise ValueError("계획의 후보가 서버에서 확인한 선택과 일치하지 않습니다.")
        source_ids = tuple(source.source_id for source in sources)
        _unique(source_ids, "원문 출처 ID")
        known_sources = set(source_ids)
        sources_by_id = {source.source_id: source for source in sources}
        if any(set(known_candidates[cid].source_refs) - known_sources for cid in selected):
            raise ValueError("선택한 후보에 확보하지 않은 출처가 있습니다.")
        for cid in selected:
            for span in known_candidates[cid].source_spans:
                text = sources_by_id[span.source_ref].text
                if span.end > len(text) or text[span.start : span.end] != span.quote:
                    raise ValueError("후보의 인용이 원문 구간과 일치하지 않습니다.")
        confirmed = {
            (entry.candidate_id, entry.source_ref)
            for entry in self.coverage
            if entry.status == "confirmed" and entry.source_ref
        }
        for item in self.items:
            candidate_sources = {
                ref for cid in item.candidate_ids for ref in known_candidates[cid].source_refs
            }
            if set(item.source_refs) - candidate_sources or set(item.source_refs) - known_sources:
                raise ValueError("변경안 근거가 선택한 후보의 원문과 일치하지 않습니다.")
            if any(
                not (set(item.source_refs) & set(known_candidates[cid].source_refs))
                for cid in item.candidate_ids
            ):
                raise ValueError("변경안에 포함된 각 후보의 근거가 필요합니다.")
            if any(
                not any((cid, ref) in confirmed for ref in item.source_refs)
                for cid in item.candidate_ids
            ):
                raise ValueError("변경안에 포함된 각 후보에는 확인한 원문 근거가 필요합니다.")
            if any(
                not any((cid, ref) in confirmed for cid in item.candidate_ids)
                for ref in item.source_refs
            ):
                raise ValueError("변경안 근거는 확인한 원문이어야 합니다.")
        for entry in self.coverage:
            if entry.source_ref and (
                entry.source_ref not in known_sources
                or entry.source_ref not in known_candidates[entry.candidate_id].source_refs
            ):
                raise ValueError("범위의 출처가 후보 원문과 일치하지 않습니다.")
            if (
                entry.status == "confirmed"
                and entry.source_ref
                and entry.model_dump(mode="json")["location"]
                != sources_by_id[entry.source_ref].location
            ):
                raise ValueError("확인 범위의 위치가 원문 출처 위치와 일치하지 않습니다.")
        if self.status in ("planned", "no_change"):
            for cid in selected:
                recorded = {
                    entry.source_ref for entry in self.coverage if entry.candidate_id == cid
                }
                if set(known_candidates[cid].source_refs) - recorded:
                    raise ValueError("선택한 후보의 원문 출처에 대한 확인 범위가 누락됐습니다.")
        if self.followup and set(self.followup.source_refs) - known_sources:
            raise ValueError("추가 확인에 알 수 없는 출처가 있습니다.")
