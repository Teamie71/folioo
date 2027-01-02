"""프로그램 설명: 경험 정리 도구의 전체 진행

- 일반 원문(메시지·파일)을 받으면 서로 다른 경험을 찾는다.
  - 없으면 변경안 없이 이유를 돌려준다.
  - 하나면 묻지 않고 바로 변경안을 만든다.
  - 둘 이상이면 사용자의 선택을 기다린다.
- 선택한 원문(selection_id·candidate_id가 있는 원문)을 받으면 변경안을 만든다(planning).
- source_refs에 파일 ID가 오면 파일 전체 원문을 불러온다. 모델이 쪽을 나눠 읽지 않아도 된다.

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2027.01.02

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 경험을 찾을 때 사용자가 쓴 요청도 전달하고, 카테고리와 함께 말한 내용은 그대로 정리 [FO-256] |
| 2027.01.02 | 이상우 | 후보가 없을 때 경험 여부를 되묻지 않고 미처리 사유 안내 [FO-293] |
"""

import logging
from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import UUID

import asyncpg

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.config import load_execution_settings
from features.experience_agent.integrations.map.map_reader import ExperienceMapRepository
from features.experience_agent.integrations.map.templates import get_template_catalog_client
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.experience_organize.candidates import (
    CandidateExtractionError,
    CandidateModel,
    default_candidate_model,
    extract_experience_candidates,
)
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceCandidate,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.planning.map_policy import MapPolicy
from features.experience_agent.tools.experience_organize.planning.planner import (
    PlanModel,
    TwoStepPlanner,
    default_plan_model,
)
from features.experience_agent.tools.experience_organize.planning.planning import (
    build_selected_organize_handler,
    validate_target_category,
)
from features.experience_agent.tools.experience_organize.selection.selection import (
    _selection_from_work,
    prepare_selection,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    selection_required_event,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    QUOTE_ROLE,
    build_selected_sources,
)
from features.experience_agent.tools.experience_organize.sources.file_context import (
    SelectedFileContextFetcher,
)
from features.experience_agent.tools.experience_organize.sources.file_sources import (
    WholeFileLoader,
    file_notices,
)
from features.experience_agent.tools.experience_organize.tool import (
    ExperienceOrganizeInput,
    file_id_ref,
)

logger = logging.getLogger(__name__)

# 사용자가 후보를 고를 수 있는 시간.
SELECTION_TTL = timedelta(minutes=5)  # 화면설계서: 선택 카드는 최대 5분 표시
# 후보 추출에 함께 보내는 사용자 요청의 최대 글자 수.
USER_MESSAGE_CHARS = 500

Handler = Callable[[ExperienceOrganizeInput, ToolExecutionContext], Awaitable[ToolResult]]


def _is_selected(source: SourceEvidence) -> bool:
    return isinstance(source.location.get("selection_id"), str) and isinstance(
        source.location.get("candidate_id"), str
    )


def _spoken_candidate(
    sources: list[SourceEvidence], context: ToolExecutionContext
) -> tuple[ExperienceCandidate, ...]:
    """이번 사용자 발언 하나만 원문일 때 그 발언 전체를 정리할 내용으로 본다."""
    if len(sources) != 1 or sources[0].source_id != f"message:{context.request.message_id}":
        return ()
    source = sources[0]
    span = CandidateSourceSpan(
        source_ref=source.source_id, start=0, end=len(source.text), quote=source.text
    )
    return (
        ExperienceCandidate(
            candidate_id="candidate-1",
            summary=" ".join(source.text.split())[:120],
            source_refs=(source.source_id,),
            source_spans=(span,),
        ),
    )


def build_organize_handler(
    selected: Handler,
    candidate_model: CandidateModel,
    *,
    expander: SelectedFileContextFetcher | None = None,
    files: WholeFileLoader | None = None,
    resolve_category: Callable[
        [ExperienceOrganizeInput, ToolExecutionContext], Awaitable[ExperienceOrganizeInput]
    ]
    | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> Handler:
    """후보 추출과 선택 원문 정리를 한 도구로 묶는다."""

    async def handle(args: ExperienceOrganizeInput, context: ToolExecutionContext) -> ToolResult:
        if resolve_category is not None:
            args = await resolve_category(args, context)
        validate_target_category(args, context)
        known = {source.source_id for source in context.sources}
        wanted = {
            ref: file_id
            for ref in args.source_refs
            if ref not in known and (file_id := file_id_ref(ref)) is not None
        }
        if not wanted or files is None:
            return await organize(args, context)
        chosen = await files.named_files(list(dict.fromkeys(wanted.values())), context)
        loaded, unreadable, first_error = [], [], None
        for file_id in chosen:
            try:
                loaded.append(await files.load(UUID(file_id), context))
            except ToolDispatchError as error:
                # 여러 파일 중 읽지 못한 파일은 건너뛰고 알린다. 모두 못 읽으면 멈춘다.
                unreadable.append(file_id)
                first_error = first_error or error
        if not loaded:
            raise first_error  # type: ignore[misc]
        whole = {item.file_id for item in loaded}
        added = tuple(source for item in loaded for source in item.sources)
        by_id = {source.source_id: source for source in context.sources}
        # 파일 전체를 읽으면 같은 파일의 일부 참조는 겹치므로 뺀다.
        refs = [
            ref
            for ref in args.source_refs
            if ref not in wanted
            and not (ref in by_id and by_id[ref].location.get("file_id") in whole)
        ]
        refs.extend(source.source_id for source in added)
        merged = {source.source_id: source for source in (*context.sources, *added)}
        result = await organize(
            args.model_copy(update={"source_refs": tuple(dict.fromkeys(refs))}),
            replace(context, sources=tuple(merged.values())),
        )
        # 불러온 원문은 선택 후 이어 정리할 때 쓰도록 상태에만 남긴다.
        kept = {source.source_id: source for source in (*added, *result.sources)}
        notices = [notice for item in loaded for notice in file_notices(item)]
        if unreadable:
            notices.append(
                f"읽지 못한 파일({', '.join(unreadable)})은 정리에서 빠졌습니다. 사용자에게 알려주세요."
            )
        # 어떤 파일을 정리했는지 모델이 확인·안내할 수 있게 한다.
        files_read = [{"file_id": item.file_id, "filename": item.filename} for item in loaded]
        data = {**result.data, "files": files_read}
        if notices:
            data = {**data, "notices": [*data.get("notices", []), *notices]}
        active_work = result.active_work
        if notices and result.requires_input and active_work:
            active_work = tuple(
                work.model_copy(update={"payload": {**work.payload, "notices": notices}})
                if work.kind == "selection"
                else work
                for work in active_work
            )
            if isinstance(data.get("selection"), dict):
                data["selection"] = {**data["selection"], "notices": notices}
        return result.model_copy(
            update={
                "sources": tuple(kept.values()),
                "sources_in_message": False,
                "data": data,
                "active_work": active_work,
            }
        )

    async def organize(args: ExperienceOrganizeInput, context: ToolExecutionContext) -> ToolResult:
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
                # 긴 글을 붙여 넣은 요청은 그 글이 원문으로 따로 전달된다.
                user_message=(context.request.user_message or "")[:USER_MESSAGE_CHARS],
            )
        except CandidateExtractionError as error:
            logger.warning("경험 후보 추출 실패: %s", error.code)
            raise ToolDispatchError(
                "candidate_extraction_failed",
                "원문에서 경험을 구분하지 못했습니다. 정리할 내용을 조금 더 구체적으로 알려주세요.",
            ) from None
        candidates = found.candidates
        if not candidates and (args.target_category_item_id or args.target_category_id):
            # 장학금처럼 프로젝트가 아닌 내용도 사용자가 카테고리와 함께 직접 말했으면 그대로 정리한다.
            candidates = _spoken_candidate(chosen, context)
        if not candidates:
            return ToolResult(
                data={
                    "status": "no_candidates",
                    "notices": [
                        "원문에서 반영 가능한 경험을 찾지 못했습니다. 저장하지 않은 이유만 안내하세요."
                    ],
                }
            )
        current = now()
        work = prepare_selection(
            request=context.request,
            activity=context.activity,
            candidates=candidates,
            sources=tuple(chosen),
            now=current,
            expires_at=current + SELECTION_TTL,
        )
        if len(candidates) > 1:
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
        candidate = candidates[0]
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


async def _validate_existing_category(
    policy, category_id: str, context: ToolExecutionContext
) -> None:
    view = await policy.view(context.activity)
    block = next((item for item in view.blocks if item.block_id == category_id), None)
    message = "".join((context.request.user_message or "").split()).casefold()
    if (
        block is None
        or block.kind != "CONTENT"
        or block.level != 3
        or block.parent_id != context.request.activity_id
        or not block.content
        or "".join(block.content.split()).casefold() not in message
    ):
        raise ToolDispatchError(
            "invalid_target_category", "요청한 사용자 카테고리를 확인해 주세요."
        )


async def _resolve_category(policy, args: ExperienceOrganizeInput, context: ToolExecutionContext):
    name = args.target_category_item_id
    if name and not any(item.get("item_id") == name for item in context.draft.items):
        view = await policy.view(context.activity)
        matches = [
            block
            for block in view.blocks
            if block.kind == "CONTENT"
            and block.level == 3
            and block.parent_id == context.request.activity_id
            and (block.content == name or block.block_id == name)
        ]
        if len(matches) == 1 and args.target_category_id is None:
            args = args.model_copy(
                update={"target_category_item_id": None, "target_category_id": matches[0].block_id}
            )
        elif not matches and name in (context.request.user_message or ""):
            raise ToolDispatchError(
                "category_not_staged",
                "새 카테고리 생성 요청이면 먼저 block_edit의 create_category를 호출하고 "
                "반환된 item_id로 다시 정리하세요. 생성 요청이 아니면 사용자에게 확인하세요.",
            )
    if args.target_category_id:
        await _validate_existing_category(policy, args.target_category_id, context)
    return args


def build_experience_organize(
    pool: asyncpg.Pool,
    *,
    model: PlanModel | None = None,
    candidate_model: CandidateModel | None = None,
    expander: SelectedFileContextFetcher | None = None,
    files: WholeFileLoader | None = None,
) -> Handler:
    """실제 맵 조회·카탈로그·후보 추출·계획 모델을 묶은 experience_organize 핸들러."""
    model_name = load_execution_settings().model
    policy = MapPolicy(ExperienceMapRepository(pool), get_template_catalog_client())

    async def existing_category(category_id: str, context: ToolExecutionContext) -> None:
        await _validate_existing_category(policy, category_id, context)

    async def resolve_category(args: ExperienceOrganizeInput, context: ToolExecutionContext):
        return await _resolve_category(policy, args, context)

    selected = build_selected_organize_handler(
        TwoStepPlanner(model or default_plan_model(model_name), policy),
        policy,
        expander,
        existing_contents=policy.existing_contents,
        validate_existing_category=existing_category,
        written=policy.written,
    )
    return build_organize_handler(
        selected,
        candidate_model or default_candidate_model(model_name),
        expander=expander,
        files=files,
        resolve_category=resolve_category,
    )


__all__ = ["SELECTION_TTL", "build_experience_organize", "build_organize_handler"]
