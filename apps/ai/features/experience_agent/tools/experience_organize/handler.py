"""프로그램 설명: experience_organize 도구 핸들러(후보 추출→선택 대기 또는 바로 정리)

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 일반 원문은 후보 추출 후 2개 이상이면 선택 대기, 1개면 바로 정리, 선택 원문은 변경안 작성 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 대기 시간 5분(디자인 기준) [FO-252] |

## 역할

- 일반 원문(메시지·파일)을 받으면 서로 다른 경험 후보를 추출한다.
  - 후보가 없으면 변경안 없이 이유를 돌려준다.
  - 후보가 하나면 묻지 않고 그 경험의 원문 묶음을 만들어 바로 변경안을 작성한다.
  - 후보가 둘 이상이면 선택 대기 상태를 만들고 사용자 선택을 기다린다.
- 선택 원문(selection_id·candidate_id가 있는 원문)을 받으면 변경안을 작성한다(planning).
"""

from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import asyncpg

from features.experience_agent.config import load_execution_settings
from features.experience_agent.integrations.map_reader import ExperienceMapRepository
from features.experience_agent.integrations.templates import get_template_catalog_client
from features.experience_agent.state import SourceEvidence
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.experience_organize.bundle import (
    QUOTE_ROLE,
    build_selected_sources,
)
from features.experience_agent.tools.experience_organize.candidates import (
    CandidateExtractionError,
    CandidateModel,
    default_candidate_model,
    extract_experience_candidates,
)
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.file_context import (
    SelectedFileContextFetcher,
)
from features.experience_agent.tools.experience_organize.map_policy import MapPolicy
from features.experience_agent.tools.experience_organize.planner import (
    PlanModel,
    TwoStepPlanner,
    default_plan_model,
)
from features.experience_agent.tools.experience_organize.planning import (
    build_selected_organize_handler,
)
from features.experience_agent.tools.experience_organize.selection import (
    _selection_from_work,
    prepare_selection,
)
from features.experience_agent.tools.experience_organize.selection_public import (
    selection_required_event,
)
from features.experience_agent.tools.experience_organize.tool import ExperienceOrganizeInput

# 사용자가 후보를 고를 수 있는 시간.
SELECTION_TTL = timedelta(minutes=5)  # 화면설계서: 선택 카드는 최대 5분 표시

Handler = Callable[[ExperienceOrganizeInput, ToolExecutionContext], Awaitable[ToolResult]]


def _is_selected(source: SourceEvidence) -> bool:
    return isinstance(source.location.get("selection_id"), str) and isinstance(
        source.location.get("candidate_id"), str
    )


def build_organize_handler(
    selected: Handler,
    candidate_model: CandidateModel,
    *,
    expander: SelectedFileContextFetcher | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> Handler:
    """후보 추출과 선택 원문 정리를 한 도구로 묶는다."""

    async def handle(args: ExperienceOrganizeInput, context: ToolExecutionContext) -> ToolResult:
        by_id = {source.source_id: source for source in context.sources}
        if any(ref not in by_id for ref in args.source_refs):
            raise ToolDispatchError("unknown_source", "확보하지 않은 원문은 정리할 수 없습니다.")
        chosen = [by_id[ref] for ref in args.source_refs]
        if all(_is_selected(source) for source in chosen):
            # 선택 원문·추가로 읽은 원문은 상태에만 남긴다. 모델은 변경안과 이유만 보면 된다.
            result = await selected(args, context)
            return result.model_copy(update={"sources_in_message": False})
        if any(_is_selected(source) for source in chosen):
            raise ToolDispatchError(
                "mixed_sources", "선택한 경험 원문과 일반 원문을 함께 정리할 수 없습니다."
            )
        try:
            found = await extract_experience_candidates(
                instruction=args.instruction,
                activity=context.activity,
                sources=chosen,
                model=candidate_model,
            )
        except CandidateExtractionError:
            raise ToolDispatchError(
                "candidate_extraction_failed",
                "원문에서 경험을 구분하지 못했습니다. 정리할 내용을 조금 더 구체적으로 알려주세요.",
            ) from None
        if not found.candidates:
            return ToolResult(
                data={
                    "status": "no_candidates",
                    "notices": [
                        "원문에서 정리할 경험을 찾지 못했습니다. 사용자에게 내용을 확인하세요."
                    ],
                }
            )
        current = now()
        work = prepare_selection(
            request=context.request,
            activity=context.activity,
            candidates=found.candidates,
            sources=tuple(chosen),
            now=current,
            expires_at=current + SELECTION_TTL,
        )
        if len(found.candidates) > 1:
            event = selection_required_event(
                work, request=context.request, activity=context.activity, now=current
            )
            return ToolResult(
                data={
                    "status": "selection_required",
                    "selection": event.model_dump(mode="json"),
                    "notices": ["정리할 경험을 사용자에게 고르게 했습니다. 선택을 기다립니다."],
                },
                active_work=(work,),
                requires_input=True,
            )
        # 후보가 하나면 묻지 않고 그 경험의 원문 묶음으로 바로 정리한다.
        selection = _selection_from_work(work)
        candidate = found.candidates[0]
        prepared = await build_selected_sources(
            request=context.request,
            selection=selection,
            submission=SelectionSubmission(
                selection_id=selection.selection_id, candidate_ids=(candidate.candidate_id,)
            ),
            sources=tuple(chosen),
            fetcher=expander,
        )
        quotes = tuple(
            source.source_id
            for source in prepared.sources
            if source.location.get("role", QUOTE_ROLE) == QUOTE_ROLE
        )
        result = await selected(
            args.model_copy(update={"source_refs": quotes}),
            replace(context, sources=(*context.sources, *prepared.sources)),
        )
        return result.model_copy(
            update={
                "sources_in_message": False,
                "sources": (*prepared.sources, *result.sources),
                "data": {
                    **result.data,
                    "experience": {
                        "candidate_id": candidate.candidate_id,
                        "summary": candidate.summary,
                    },
                },
            }
        )

    return handle


def build_experience_organize(
    pool: asyncpg.Pool,
    *,
    model: PlanModel | None = None,
    candidate_model: CandidateModel | None = None,
    expander: SelectedFileContextFetcher | None = None,
) -> Handler:
    """실제 맵 조회·카탈로그·후보 추출·계획 모델을 묶은 experience_organize 핸들러."""
    model_name = load_execution_settings().model
    policy = MapPolicy(ExperienceMapRepository(pool), get_template_catalog_client())
    selected = build_selected_organize_handler(
        TwoStepPlanner(model or default_plan_model(model_name), policy),
        policy,
        expander,
        existing_contents=policy.existing_contents,
    )
    return build_organize_handler(
        selected, candidate_model or default_candidate_model(model_name), expander=expander
    )


__all__ = ["SELECTION_TTL", "build_experience_organize", "build_organize_handler"]
