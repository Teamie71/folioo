"""프로그램 설명: 선택된 원문을 검증해 경험 정리 변경안으로 연결

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 원문 기반 변경안 검증 핸들러 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/experience_organize_handler.py`에서 `tools/experience_organize/planning.py`로 이동 [FO-252] |

계획 모델과 현재 맵·템플릿 정책 검증은 호출자가 주입한다. 실제 맵 저장은 하지 않는다.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Protocol

from features.experience_agent.context import CurrentActivity
from features.experience_agent.state import DraftState, SourceEvidence
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceCandidate,
    ExperiencePlan,
)
from features.experience_agent.tools.experience_organize.tool import ExperienceOrganizeInput


@dataclass(frozen=True)
class SelectedPlanInput:
    """서버가 확인한 선택 경험과 해당 원문만 계획 모델에 전달한다."""

    instruction: str
    activity: CurrentActivity
    candidates: tuple[ExperienceCandidate, ...]
    sources: tuple[SourceEvidence, ...]


class SelectedPlanner(Protocol):
    async def __call__(self, plan_input: SelectedPlanInput) -> ExperiencePlan: ...


PlanPolicy = Callable[[ExperiencePlan, ToolExecutionContext], Awaitable[bool]]


def _selected_candidates(sources: tuple[SourceEvidence, ...]) -> tuple[ExperienceCandidate, ...]:
    """선택 구간의 서버 출처 정보로 후보를 재구성한다."""
    groups: dict[str, list[SourceEvidence]] = {}
    selection_id: str | None = None
    for source in sources:
        candidate_id = source.location.get("candidate_id")
        source_selection_id = source.location.get("selection_id")
        if (
            not isinstance(candidate_id, str)
            or not candidate_id.strip()
            or not isinstance(source_selection_id, str)
        ):
            raise ToolDispatchError("unselected_source", "선택한 경험의 원문만 정리할 수 있습니다.")
        if selection_id is None:
            selection_id = source_selection_id
        if source_selection_id != selection_id or not source.text.strip():
            raise ToolDispatchError("unselected_source", "같은 선택의 유효한 원문이 필요합니다.")
        groups.setdefault(candidate_id, []).append(source)
    if not groups:
        raise ToolDispatchError("missing_source", "정리할 경험 원문이 필요합니다.")
    return tuple(
        ExperienceCandidate(
            candidate_id=candidate_id,
            summary=items[0].text,
            source_refs=tuple(item.source_id for item in items),
            source_spans=tuple(
                CandidateSourceSpan(
                    source_ref=item.source_id, start=0, end=len(item.text), quote=item.text
                )
                for item in items
            ),
        )
        for candidate_id, items in groups.items()
    )


def build_selected_organize_handler(planner: SelectedPlanner, validate_policy: PlanPolicy):
    """계획 모델과 맵 정책을 모두 주입받은 경우에만 핸들러를 만든다."""

    async def handle(args: ExperienceOrganizeInput, context: ToolExecutionContext) -> ToolResult:
        available = {source.source_id: source for source in context.sources}
        if len(available) != len(context.sources) or set(args.source_refs) != set(available):
            raise ToolDispatchError(
                "selection_scope_mismatch", "선택한 원문 전체만 전달해야 합니다."
            )
        candidates = _selected_candidates(context.sources)
        plan_input = SelectedPlanInput(
            args.instruction, context.activity, candidates, context.sources
        )
        plan = ExperiencePlan.model_validate(await planner(plan_input))
        plan.validate_evidence(candidates, context.sources)
        by_id = {source.source_id: source for source in context.sources}
        for item in plan.items:
            content = item.change.content
            if content is not None and not any(
                content == by_id[ref].text for ref in item.source_refs
            ):
                raise ToolDispatchError(
                    "unsupported_text", "원문과 일치하지 않는 변경안은 사용할 수 없습니다."
                )
        if not await validate_policy(plan, context):
            raise ToolDispatchError(
                "invalid_map_policy", "현재 활동과 템플릿에 맞지 않는 변경안입니다."
            )
        draft = None
        if plan.status == "planned":
            additions = tuple(
                {
                    **item.change.model_dump(mode="json"),
                    "source_refs": list(item.source_refs),
                    "candidate_ids": list(item.candidate_ids),
                }
                for item in plan.items
            )
            draft = DraftState(
                version=context.draft.version + 1, items=(*context.draft.items, *additions)
            )
        return ToolResult(data={"plan": plan.model_dump(mode="json")}, draft=draft)

    return handle
