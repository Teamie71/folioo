"""프로그램 설명: 계획 모델의 결과를 검사해 변경안으로 만들기

계획 모델과 맵 규칙 검사는 호출한 쪽이 넣어 준다. 실제 맵에는 저장하지 않는다.

- 선택한 원문(selection_id·candidate_id가 있는 원문)만 받아 경험별로 묶어 전달한다.
- 주변 원문(role context)은 계획이 확인(coverage confirmed)해야 근거로 쓸 수 있다.
- 원문이 더 필요하고(needs_source) 이어 읽을 위치가 있으면 이웃 쪽을 읽고 다시 계획한다(최대 2회).
- 원문이 부족하거나 확인 질문이 필요하면 변경안을 만들지 않고 이유·질문을 돌려준다.
- 변경안을 만들었어도 확인하지 못한 원문이 남았으면 안내(notices)에 함께 알린다.

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2027.01.02

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 확인하지 못한 원문 안내 추가, 자동 저장되는 변경안을 끝난 일로 답하도록 안내 수정 [FO-256] |
| 2026.12.23 | 최진혁 | 원문과 표현이 달라 뺀 사실을 알리도록 안내 추가 [FO-256] |
| 2027.01.02 | 이상우 | 미처리 사유와 저장 결과를 구분하고 사전 확인 유도 제거, 실제로 넣은 카테고리와 문장을 결과에 포함하고 확인을 마친 원문 목록은 제외 [FO-293] |
"""

from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Literal, Protocol

from pydantic import JsonValue, ValidationError

from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.agent.state import DraftState, SourceEvidence
from features.experience_agent.integrations.contracts import CommitAddItem, CommitUpdateItem
from features.experience_agent.tools.block_edit.validation import is_recorded_edit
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
from features.experience_agent.tools.experience_organize.planning.fact_guard import (
    unsupported_tokens,
)
from features.experience_agent.tools.experience_organize.planning.map_policy import PolicyIssue
from features.experience_agent.tools.experience_organize.planning.reconcile import (
    ReconcileError,
    latest_update,
    plan_additions,
    preserves_content,
    staged_items,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    CONTEXT_ROLE,
    NOTES_KEY,
    QUOTE_ROLE,
    context_source,
    extend_record,
)
from features.experience_agent.tools.experience_organize.sources.file_context import (
    SelectedFileContextFetcher,
)
from features.experience_agent.tools.experience_organize.tool import ExperienceOrganizeInput

# 원문이 부족하다는 계획에 이웃 쪽을 더 읽고 다시 계획하는 최대 횟수와 한 번에 읽는 글자 수.
MAX_EXTEND_ROUNDS = 2
EXTEND_CHARS = 3_000

Direction = Literal["before", "after"]


# (변경안 전체, 이번 작업 ID, 실행 문맥) → 카테고리별 문장
WrittenLines = Callable[
    [Sequence[Mapping[str, JsonValue]], set[str], ToolExecutionContext],
    Awaitable[dict[str, list[str]]],
]


@dataclass(frozen=True)
class CandidateBundle:
    """한 경험의 인용(확인된 근거)과 주변 원문(소속 미확인), 더 읽을 수 있는 방향."""

    candidate_id: str
    quotes: tuple[SourceEvidence, ...]
    context: tuple[SourceEvidence, ...]
    extendable: tuple[Direction, ...]


@dataclass(frozen=True)
class SelectedPlanInput:
    """서버가 확인한 선택 경험과 해당 원문만 계획 모델에 전달한다."""

    instruction: str
    activity: CurrentActivity
    candidates: tuple[ExperienceCandidate, ...]
    sources: tuple[SourceEvidence, ...]
    bundles: tuple[CandidateBundle, ...] = ()
    notes: tuple[dict[str, JsonValue], ...] = ()
    # 앞선 저장 전 변경안. 계획 모델이 같은 블록을 다시 고칠 때 앞선 내용을 보존하게 한다.
    draft: DraftState = DraftState()
    target_category_item_id: str | None = None
    target_category_id: str | None = None


def validate_target_category(args: ExperienceOrganizeInput, context: ToolExecutionContext) -> None:
    """현재 요청에서 검증해 만든 사용자 카테고리만 새 내용의 부모로 허용한다."""
    if args.target_category_id and args.target_category_item_id:
        raise ToolDispatchError("invalid_target_category", "카테고리 대상을 하나만 지정해 주세요.")
    target = args.target_category_item_id
    if target is None:
        return
    category = next((item for item in context.draft.items if item.get("item_id") == target), None)
    if (
        category is None
        or category.get("action") != "add"
        or category.get("parent_id") != context.request.activity_id
        or category.get("section_kind") is not None
        or category.get("slot_id") is not None
        or not isinstance(category.get("explicit_request"), dict)
        or not is_recorded_edit(context.draft, category)
    ):
        raise ToolDispatchError(
            "invalid_target_category", "현재 요청에서 만든 사용자 카테고리를 확인해 주세요."
        )
    name = category.get("content")
    message = context.request.user_message or ""
    if (
        not isinstance(name, str)
        or not name.strip()
        or "".join(name.split()).casefold() not in "".join(message.split()).casefold()
    ):
        raise ToolDispatchError(
            "target_category_unclear", "사용자가 지정한 카테고리인지 확인해 주세요."
        )


class SelectedPlanner(Protocol):
    async def __call__(self, plan_input: SelectedPlanInput) -> ExperiencePlan: ...


# 맵 정책은 통과 여부(bool) 또는 문제 목록(비어 있으면 통과)을 돌려준다.
PlanPolicy = Callable[
    [ExperiencePlan, ToolExecutionContext], Awaitable[bool | Sequence[PolicyIssue]]
]
ExistingContents = Callable[[ToolExecutionContext], Awaitable[Mapping[str, str]]]


def _selection_source(source: SourceEvidence) -> bool:
    location = source.location
    candidate_id = location.get("candidate_id")
    return (
        isinstance(candidate_id, str)
        and bool(candidate_id.strip())
        and isinstance(location.get("selection_id"), str)
        and location.get("role", QUOTE_ROLE) in (QUOTE_ROLE, CONTEXT_ROLE)
        and bool(source.text.strip())
    )


def _selection_scope(
    sources: tuple[SourceEvidence, ...], refs: tuple[str, ...]
) -> list[SourceEvidence]:
    """참조한 경험들의 선택 원문 전체. 선택 밖 원문이나 다른 선택이 섞이면 거절한다."""
    by_id = {source.source_id: source for source in sources}
    if len(by_id) != len(sources):
        raise ToolDispatchError("selection_scope_mismatch", "같은 원문 참조가 중복됐습니다.")
    if any(ref not in by_id or not _selection_source(by_id[ref]) for ref in refs):
        raise ToolDispatchError("unselected_source", "선택한 경험의 원문만 정리할 수 있습니다.")
    selections = {by_id[ref].location["selection_id"] for ref in refs}
    if len(selections) != 1:
        raise ToolDispatchError("unselected_source", "같은 선택의 원문만 함께 정리할 수 있습니다.")
    chosen = {by_id[ref].location["candidate_id"] for ref in refs}
    return [
        source
        for source in sources
        if _selection_source(source)
        and source.location["selection_id"] in selections
        and source.location["candidate_id"] in chosen
    ]


def _frontier(
    context: tuple[SourceEvidence, ...],
    direction: Direction,
    exhausted: frozenset = frozenset(),
    source_ref: str | None = None,
) -> tuple[SourceEvidence, dict] | None:
    """아직 이어 읽지 않은 가장 바깥 위치. 이미 읽었거나 더 읽을 수 없던 위치는 제외한다.

    source_ref를 주면 그 주변 원문의 위치만 고른다.
    """
    used = {
        (
            item.location.get("file_id"),
            item.location.get("extraction_id"),
            item.location["extended_from"][0],
            tuple(item.location["extended_from"][1]),
        )
        for item in context
        if isinstance(item.location.get("extended_from"), list)
    }
    found = [
        (source, record)
        for source in context
        for record in source.location.get("extend", ()) or ()
        if isinstance(record, dict)
        and record.get("direction") == direction
        and (record["file_id"], record["extraction_id"], direction, tuple(record["position"]))
        not in used
        and (record["file_id"], record["extraction_id"], direction, tuple(record["position"]))
        not in exhausted
        and (source_ref is None or source.source_id == source_ref)
    ]
    if not found:
        return None
    pick = max if direction == "after" else min
    return pick(found, key=lambda item: tuple(item[1]["position"]))


def _bundles(
    scope: list[SourceEvidence], exhausted: frozenset = frozenset()
) -> tuple[CandidateBundle, ...]:
    order: list[str] = []
    groups: dict[str, list[SourceEvidence]] = {}
    for source in scope:
        candidate_id = source.location["candidate_id"]
        if candidate_id not in groups:
            order.append(candidate_id)
            groups[candidate_id] = []
        groups[candidate_id].append(source)
    bundles = []
    for candidate_id in order:
        items = groups[candidate_id]
        quotes = tuple(s for s in items if s.location.get("role", QUOTE_ROLE) == QUOTE_ROLE)
        context = tuple(s for s in items if s.location.get("role") == CONTEXT_ROLE)
        if not quotes:
            raise ToolDispatchError("missing_source", "선택한 경험의 인용 원문이 필요합니다.")
        extendable = tuple(
            direction
            for direction in ("before", "after")
            if _frontier(context, direction, exhausted)
        )
        bundles.append(CandidateBundle(candidate_id, quotes, context, extendable))
    return tuple(bundles)


def _candidates(bundles: tuple[CandidateBundle, ...]) -> tuple[ExperienceCandidate, ...]:
    """경험별 원문 전체로 후보를 재구성한다.

    주변 원문도 구간으로 넣지만 근거로 쓰려면 계획의 확인(coverage confirmed)이 필요하다.
    """
    return tuple(
        ExperienceCandidate(
            candidate_id=bundle.candidate_id,
            summary=bundle.quotes[0].text,
            source_refs=tuple(s.source_id for s in (*bundle.quotes, *bundle.context)),
            source_spans=tuple(
                CandidateSourceSpan(
                    source_ref=item.source_id, start=0, end=len(item.text), quote=item.text
                )
                for item in (*bundle.quotes, *bundle.context)
            ),
        )
        for bundle in bundles
    )


def _targets(plan: ExperiencePlan, bundles: tuple[CandidateBundle, ...]):
    """계획이 요청한 추가 조회 중 이어 읽을 위치가 남은 (경험, 방향, 주변 원문)만 고른다."""
    known = {bundle.candidate_id: bundle for bundle in bundles}
    targets: list[tuple[str, Direction, str | None]] = []
    for item in plan.followup.ranges if plan.followup else ():
        candidate_id, direction = item.get("candidate_id"), item.get("direction")
        source_ref = item.get("source_ref")
        target = (candidate_id, direction, source_ref if isinstance(source_ref, str) else None)
        if (
            candidate_id in known
            and direction in known[candidate_id].extendable
            and target not in targets
        ):
            targets.append(target)  # type: ignore[arg-type]
    return targets


_NOTICES = {
    "needs_source": (
        "선택한 경험을 정리하기에 원문이 부족하고 더 읽을 수 있는 범위가 없거나 추가 조회 한도에 "
        "도달했습니다. 확인한 내용과 확인하지 못한 범위를 구분해 알리고 추측해서 정리하지 마세요."
    ),
    "needs_clarification": "변경안이 없습니다. 처리하지 못한 이유를 설명하고 승인이나 추가 정보를 기다리지 마세요.",
    "failed": "정리하지 못했습니다. followup.reason을 사용자에게 설명하세요.",
    "no_change": "선택한 경험에서 현재 활동에 새로 반영할 내용이 없습니다.",
    "planned": (
        "이 변경안은 답변 뒤 서버가 자동 저장하고, 실패하면 서버가 답변을 바꿉니다. 사용자에게는 "
        "'○○에 정리했어요'처럼 끝난 일로 답하고 '준비됐다'·'정리하겠다'고 하지 마세요."
    ),
}
_WRITTEN_NOTICE = (
    "실제로 저장되는 것은 written의 카테고리와 문장뿐입니다. 위치와 내용은 written에 있는 대로만 안내하고, "
    "거기에 없는 내용을 정리했다거나 기록해 두었다고 하지 마세요."
)
_LEFT_OUT_NOTICE = (
    "원문과 표현이 많이 달라 넣지 않은 내용은 plan.left_out을 확인하고, 미반영 범위만 안내하세요."
)
_UNCONFIRMED_NOTICE = (
    "고른 경험의 내용인지 확인하지 못한 원문이 있어 그 부분은 변경안에 넣지 않았습니다"
    "(plan.coverage 참고). 정리한 내용과 함께 일부는 확인하지 못했다고 사용자에게 알리세요."
)


def _bundle_notes(scope: list[SourceEvidence]) -> list[dict[str, JsonValue]]:
    notes: list[dict[str, JsonValue]] = []
    for source in scope:
        for note in source.location.get(NOTES_KEY) or ():
            if isinstance(note, dict) and note not in notes:
                notes.append(note)
    return notes


def _plan_for_model(plan: ExperiencePlan) -> dict[str, JsonValue]:
    """모델에 보여 줄 변경안. 확인을 마친 원문 목록은 빼고 확인하지 못한 것만 남긴다.

    긴 파일은 이 목록이 결과의 절반을 넘어, 정리에 성공하고도 입력 한도를 넘겨 저장하지 못했다.
    """
    data = plan.model_dump(mode="json")
    data["coverage"] = [
        {"candidate_id": item.candidate_id, "status": item.status, "reason": item.reason}
        for item in plan.coverage
        if item.status != "confirmed"
    ]
    return data


def build_selected_organize_handler(
    planner: SelectedPlanner,
    validate_policy: PlanPolicy,
    expander: SelectedFileContextFetcher | None = None,
    existing_contents: ExistingContents | None = None,
    validate_existing_category: Callable[[str, ToolExecutionContext], Awaitable[None]]
    | None = None,
    written: WrittenLines | None = None,
):
    """계획 모델과 맵 정책을 모두 주입받은 경우에만 핸들러를 만든다.

    expander가 있으면 원문이 부족하다는 계획에 같은 파일의 이웃 쪽을 더 읽는다.
    existing_contents가 있으면 기존 블록 수정에 그 블록의 기존 내용도 근거로 인정한다.
    written이 있으면 넣은 문장을 카테고리별로 함께 알려 준다.
    """

    async def handle(args: ExperienceOrganizeInput, context: ToolExecutionContext) -> ToolResult:
        validate_target_category(args, context)
        if args.target_category_id:
            if validate_existing_category is None:
                raise ToolDispatchError("invalid_target_category", "카테고리를 확인할 수 없습니다.")
            await validate_existing_category(args.target_category_id, context)
        scope = _selection_scope(context.sources, args.source_refs)
        added: list[SourceEvidence] = []
        # 묶음을 만들 때 남긴 기록(담지 못한 주변 원문 등)부터 전달한다.
        notes: list[dict[str, JsonValue]] = _bundle_notes(scope)
        # 이번 호출에서 읽었지만 더 읽을 내용이 없던 위치. 같은 위치를 다시 읽지 않는다.
        exhausted: set[tuple] = set()
        for round_no in range(MAX_EXTEND_ROUNDS + 1):
            bundles = _bundles(scope, frozenset(exhausted))
            candidates = _candidates(bundles)
            plan_input = SelectedPlanInput(
                args.instruction,
                context.activity,
                candidates,
                tuple(scope),
                bundles,
                tuple(notes),
                context.draft,
                args.target_category_item_id,
                args.target_category_id,
            )
            try:
                plan = ExperiencePlan.model_validate(await planner(plan_input))
                plan.validate_evidence(candidates, tuple(scope))
            except ToolDispatchError:
                raise
            except (ValidationError, ValueError):
                raise ToolDispatchError(
                    "invalid_plan", "선택한 경험의 원문과 맞지 않는 정리 결과입니다."
                ) from None
            if plan.status != "needs_source" or expander is None or round_no == MAX_EXTEND_ROUNDS:
                break
            targets = _targets(plan, bundles)
            progressed = False
            for candidate_id, direction, wanted in targets:
                bundle = next(b for b in bundles if b.candidate_id == candidate_id)
                picked = _frontier(
                    bundle.context, direction, frozenset(exhausted), wanted
                ) or _frontier(bundle.context, direction, frozenset(exhausted))
                if picked is None:
                    continue
                origin, record = picked
                position = (record["position"][0], record["position"][1])
                result = await expander.read_from(
                    request=context.request,
                    candidate_id=candidate_id,
                    source_ref=origin.source_id,
                    file_id=record["file_id"],
                    extraction_id=record["extraction_id"],
                    direction=direction,
                    position=position,
                    stops=tuple(tuple(stop) for stop in record["stops"]),
                    max_chars=EXTEND_CHARS,
                )
                for unread in result.unread_units:
                    notes.append(
                        {
                            "candidate_id": candidate_id,
                            "reason": "unit_unreadable",
                            "unit_no": unread.unit_no,
                            "error_code": unread.error_code,
                        }
                    )
                if result.status != "read" or result.source is None:
                    exhausted.add((record["file_id"], record["extraction_id"], direction, position))
                    notes.append(
                        {
                            "candidate_id": candidate_id,
                            "direction": direction,
                            "reason": result.status,
                            "error_code": result.error_code,
                        }
                    )
                    continue
                source = context_source(
                    selection_id=origin.location["selection_id"],
                    candidate_id=candidate_id,
                    index=f"{record['file_id']}-{record['extraction_id']}-{direction}-{position[0]}-{position[1]}",
                    kind=result.source.kind,
                    text=result.source.text,
                    location={
                        **result.source.location,
                        "file_source_id": result.source.source_id,
                        "direction": direction,
                        "file_id": record["file_id"],
                        "extraction_id": record["extraction_id"],
                        "extended_from": [direction, [position[0], position[1]]],
                        "extend": (
                            [extend_record(record, direction, result.next_position)]
                            if result.next_position is not None
                            else []
                        ),
                    },
                )
                scope.append(source)
                added.append(source)
                progressed = True
            if not progressed:
                break
        by_id = {source.source_id: source for source in scope}
        draft = None
        lines: dict[str, list[str]] = {}
        if plan.status == "planned":
            if args.target_category_item_id is not None and any(
                not isinstance(item.change, CommitAddItem)
                or item.change.parent_item_id != args.target_category_item_id
                or item.change.section_kind is not None
                or item.change.slot_id is not None
                for item in plan.items
            ):
                raise ToolDispatchError(
                    "invalid_target_category", "요청한 카테고리 아래에만 내용을 추가해 주세요."
                )
            if args.target_category_id is not None and any(
                not isinstance(item.change, CommitAddItem)
                or item.change.parent_id != args.target_category_id
                or item.change.section_kind is not None
                or item.change.slot_id is not None
                for item in plan.items
            ):
                raise ToolDispatchError(
                    "invalid_target_category", "요청한 카테고리 아래에만 내용을 추가해 주세요."
                )
            existing = await existing_contents(context) if existing_contents else {}
            for item in plan.items:
                content = item.change.content
                if content is None:
                    continue
                allowed = [by_id[ref].text for ref in item.source_refs]
                if isinstance(item.change, CommitUpdateItem):
                    previous = latest_update(context.draft.items, item.change.target_id)
                    if previous is not None:
                        before = previous.get("content")
                        if isinstance(before, str):
                            if not preserves_content(before, content):
                                raise ToolDispatchError(
                                    "draft_content_removed", "기존 변경안의 내용을 보존해 주세요."
                                )
                            allowed.append(before)
                    else:
                        allowed.append(existing.get(str(item.change.target_id), ""))
                if unsupported_tokens(content, allowed):
                    raise ToolDispatchError(
                        "unsupported_text",
                        "원문과 일치하지 않는 숫자·이름이 있는 변경안은 사용할 수 없습니다.",
                    )
            verdict = await validate_policy(plan, context)
            if verdict is False or (not isinstance(verdict, bool) and verdict):
                detail = (
                    ", ".join(f"{issue.code}({issue.item_id})" for issue in verdict)
                    if not isinstance(verdict, bool)
                    else ""
                )
                raise ToolDispatchError(
                    "invalid_map_policy",
                    "현재 활동과 템플릿에 맞지 않는 변경안입니다."
                    + (f" 문제: {detail}" if detail else ""),
                )
            try:
                items = staged_items(context.draft.items, plan_additions(plan))
            except ReconcileError as error:
                raise ToolDispatchError("invalid_plan", str(error)) from None
            draft = DraftState(
                version=context.draft.version + 1,
                items=items,
                edit_call_receipts=context.draft.edit_call_receipts,
            )
            if written is not None:
                ids = {item.change.item_id for item in plan.items}
                lines = await written(items, ids, context)
        notices = [_NOTICES[plan.status]]
        if lines:
            notices.append(_WRITTEN_NOTICE)
        if plan.status == "planned" and any(item.status != "confirmed" for item in plan.coverage):
            notices.append(_UNCONFIRMED_NOTICE)
        if plan.left_out:
            notices.append(_LEFT_OUT_NOTICE)
        return ToolResult(
            data={
                "plan": _plan_for_model(plan),
                **({"written": lines} if lines else {}),
                "notes": notes,
                "notices": notices,
            },
            sources=tuple(added),
            draft=draft,
        )

    return handle
