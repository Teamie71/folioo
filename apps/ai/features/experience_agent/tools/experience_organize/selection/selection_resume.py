"""프로그램 설명: 사용자가 경험을 고른 뒤 실행을 이어 가기 위한 상태 만들기

checkpoint에 넣을 값만 만들고, 제출 확보(claim_waiting_selection)와 실행은 실행기가 맡는다.
이어서 실행하면 고른 원문으로 experience_organize를 부르고, 결과를 안내한 뒤 변경안을 저장한다.

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2027.01.03

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.29 | 최진혁 | 일부만 고르면 고른 경험만 적은 지시로 정리 [FO-281] |
| 2026.12.30 | 최진혁 | 고르기 전에 만든 변경안을 빼고 고른 경험을 다시 정리 [FO-281] |
| 2027.01.02 | 이상우 | 고른 뒤 정리가 거절되면 고른 경험의 원문으로 다시 정리 [FO-293] |
| 2027.01.03 | 이상우 | 고른 경험을 AI가 취소하지 못하게 하고, 정리 결과로 완료 여부 판단 [FO-293] |
"""

import json

from langchain_core.messages import AIMessage, ToolMessage, messages_from_dict, messages_to_dict
from pydantic import JsonValue

from features.experience_agent.agent.state import AgentState, SourceEvidence
from features.experience_agent.tools.contracts import ToolDispatchError, ToolResult
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.planning.planner import TOO_LONG_REASON
from features.experience_agent.tools.experience_organize.selection.early_drafts import (
    exclude_early_drafts,
)
from features.experience_agent.tools.experience_organize.selection.selection import (
    _selection_from_work,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    QUOTE_ROLE,
    SelectedSources,
)
from features.experience_agent.tools.experience_organize.sources.context import _origin

TOOL_NAME = "experience_organize"
# 경험을 고른 뒤 서버가 남기는 정리 호출의 ID 앞부분.
CHOSEN_CALL_PREFIX = "selection-"


# 고른 경험을 정리하다 실패했을 때 처음 시도를 포함한 최대 횟수.
MAX_CHOSEN_ATTEMPTS = 3
# 선택 뒤의 정리 호출은 서버가 남기므로, 알려 주지 않으면 모델이 스스로 고른 것으로 오해해 취소한다.
_CHOSEN_NOTICE = (
    "여기 정리한 경험은 사용자가 선택 화면에서 직접 고른 것입니다. 선택은 이미 끝났으니 "
    "변경안에서 빼거나 다시 고르게 하지 마세요."
)


def waiting_selection(state: AgentState) -> ExperienceSelection | None:
    """checkpoint의 진행 중인 선택. 없거나 여러 개면 None."""
    works = [w for w in state.active_work if w.kind == "selection" and w.status == "active"]
    return _selection_from_work(works[0]) if len(works) == 1 else None


def overlapping_candidates(
    selection: ExperienceSelection,
    submission: SelectionSubmission,
    sources: tuple[SourceEvidence, ...] = (),
) -> tuple[str, ...]:
    """고른 경험과 같은 원문 구간을 쓰는, 고르지 않은 후보. 함께 골라야 정리할 수 있다."""
    chosen = set(submission.candidate_ids)
    by_id = {source.source_id: source for source in sources}

    def overlap(left, right):
        if left.source_ref == right.source_ref:
            return left.start < right.end and left.end > right.start
        if left.source_ref not in by_id or right.source_ref not in by_id:
            return False
        left_root, left_unit, left_base = _origin(by_id[left.source_ref])
        right_root, right_unit, right_base = _origin(by_id[right.source_ref])
        return (
            left_root == right_root
            and left_unit is not None
            and left_unit == right_unit
            and left_base is not None
            and right_base is not None
            and left_base + left.start < right_base + right.end
            and left_base + left.end > right_base + right.start
        )

    picked = [
        span
        for candidate in selection.candidates
        if candidate.candidate_id in chosen
        for span in candidate.source_spans
    ]
    return tuple(
        candidate.candidate_id
        for candidate in selection.candidates
        if candidate.candidate_id not in chosen
        and any(overlap(other, span) for other in candidate.source_spans for span in picked)
    )


def _waiting_args(state: AgentState) -> dict[str, JsonValue]:
    """선택 대기를 만든 정리 호출의 지시와 선택적 카테고리 대상을 복원한다."""
    messages = messages_from_dict(list(state.tool_messages))
    waiting_ids = set()
    for message in messages:
        if isinstance(message, ToolMessage) and message.name == TOOL_NAME:
            try:
                status = json.loads(message.content).get("status")
            except (TypeError, ValueError, AttributeError):
                continue
            if status == "awaiting_input":
                waiting_ids.add(message.tool_call_id)
    for message in reversed(messages):
        if isinstance(message, AIMessage):
            for call in message.tool_calls:
                instruction = call["args"].get("instruction")
                if call["id"] in waiting_ids and isinstance(instruction, str) and instruction:
                    result = {"instruction": instruction}
                    target = call["args"].get("target_category_item_id")
                    if isinstance(target, str) and target.strip():
                        result["target_category_item_id"] = target
                    target_id = call["args"].get("target_category_id")
                    if isinstance(target_id, str) and target_id.strip():
                        result["target_category_id"] = target_id
                    return result
    return {"instruction": state.request.user_message or "선택한 경험을 정리해줘"}


def _organized_separately(state: AgentState) -> bool:
    """AI가 정리를 여러 번으로 나눠 불렀는지. 그러면 지시 하나에 모든 경험이 적혀 있지 않다."""
    calls = [
        call
        for message in messages_from_dict(list(state.tool_messages))
        if isinstance(message, AIMessage)
        for call in message.tool_calls
        if call["name"] == TOOL_NAME
    ]
    return len(calls) > 1


def _chosen_instruction(
    state: AgentState, selection: ExperienceSelection, quotes: list[SourceEvidence]
) -> str | None:
    """고른 경험만 적은 지시. 한 번에 정리하려던 경험을 모두 골랐으면 처음 지시를 쓰도록 None."""
    chosen = {source.location["candidate_id"] for source in quotes}
    picked = [c.summary for c in selection.candidates if c.candidate_id in chosen]
    if len(picked) == len(selection.candidates) and not _organized_separately(state):
        return None
    lines = "\n".join(f"- {summary}" for summary in picked)
    return f"사용자가 고른 아래 경험만 정리합니다. 다른 경험은 넣지 않습니다.\n{lines}"


def _with_submission(messages: list[dict], picked: list[str], others: list[str]) -> list[dict]:
    """선택을 기다린다는 기록을 사용자가 고른 결과로 바꾼다.

    그대로 두면 모델은 사용자가 답하기 전에 자신이 골라 정리한 것으로 보고, 취소하거나 사과한다.
    """
    content = {
        "status": "ok",
        "data": {
            "status": "selection_submitted",
            "selected_by_user": picked,
            "not_selected": others,
            "notices": [
                "사용자가 선택 화면에서 직접 골라 제출했습니다. 이어지는 정리는 이 선택에 따른 것입니다."
            ],
        },
        "sources": [],
        "draft": None,
    }
    result = []
    for message in messages_from_dict(messages):
        if isinstance(message, ToolMessage) and message.name == TOOL_NAME:
            try:
                waiting = json.loads(message.content).get("status") == "awaiting_input"
            except (TypeError, ValueError, AttributeError):
                waiting = False
            if waiting:
                text = json.dumps(content, ensure_ascii=False)
                message = message.model_copy(update={"content": text})
        result.append(message)
    return messages_to_dict(result)


def selection_resume_values(
    state: AgentState,
    selection: ExperienceSelection,
    prepared: SelectedSources,
) -> dict[str, JsonValue]:
    """미리 만든 변경안을 빼고 선택 대기를 끝낸 뒤, 고른 원문으로 정리하는 호출을 남긴다.

    as_node="agent"로 넣으면 다음 단계는 도구 실행이다. 모델 호출 한 번을 아끼고,
    고른 경험만 정리하도록 원문 참조를 서버가 정한다.
    """
    known = {source.source_id: source for source in state.sources}
    for source in prepared.sources:
        if source.source_id in known and known[source.source_id] != source:
            raise ValueError("같은 원문 참조에 서로 다른 내용이 있습니다.")
        known[source.source_id] = source
    quotes = [
        source
        for source in prepared.sources
        if source.location.get("role", QUOTE_ROLE) == QUOTE_ROLE
    ]
    if not quotes:
        raise ValueError("선택한 경험의 인용이 없습니다.")
    args = {**_waiting_args(state), "source_refs": [source.source_id for source in quotes]}
    if instruction := _chosen_instruction(state, selection, quotes):
        args["instruction"] = instruction
    call = AIMessage(
        content="사용자가 선택 화면에서 고른 경험을 정리합니다.",
        tool_calls=[
            {
                "id": f"{CHOSEN_CALL_PREFIX}{selection.selection_id}",
                "name": TOOL_NAME,
                "args": args,
            }
        ],
    )
    active = tuple(
        work
        for work in state.active_work
        if not (work.kind == "selection" and work.status == "active")
    )
    draft, messages = exclude_early_drafts(state, selection)
    chosen = {source.location["candidate_id"] for source in quotes}
    picked = [c.summary for c in selection.candidates if c.candidate_id in chosen]
    others = [c.summary for c in selection.candidates if c.candidate_id not in chosen]
    messages = _with_submission(messages, picked, others)
    candidate = AgentState.model_validate(
        {
            **state.checkpoint_values(),
            "sources": [source.model_dump(mode="json") for source in known.values()],
            "active_work": [work.model_dump(mode="json") for work in active],
            "draft": draft.model_dump(mode="json"),
            "tool_messages": [*messages, *messages_to_dict([call])],
            "phase": "working",
        }
    )
    values = candidate.checkpoint_values()
    return {
        key: values[key] for key in ("sources", "active_work", "draft", "tool_messages", "phase")
    }


def retryable_plan_reason(payload: dict) -> str | None:
    """도구는 끝났지만 변경안을 만들지 못했고, 다시 부르면 나아질 수 있을 때의 이유."""
    data = payload.get("data")
    plan = data.get("plan") if isinstance(data, dict) else None
    if not isinstance(plan, dict) or plan.get("status") not in ("failed", "needs_clarification"):
        return None
    reason = str((plan.get("followup") or {}).get("reason") or "정리하지 못했습니다.")
    return None if reason == TOO_LONG_REASON else reason


def _chosen_call(state: AgentState) -> tuple[dict | None, list[dict]]:
    """경험을 고른 뒤 서버가 남긴 정리 호출과 그때부터의 정리 결과."""
    chosen, results = None, []
    for message in messages_from_dict(list(state.tool_messages)):
        if isinstance(message, AIMessage):
            for call in message.tool_calls:
                if call["name"] == TOOL_NAME and str(call["id"]).startswith(CHOSEN_CALL_PREFIX):
                    chosen, results = call, []
        elif isinstance(message, ToolMessage) and message.name == TOOL_NAME and chosen:
            results.append(json.loads(message.content))
    return chosen, results


def _chosen_sources(state: AgentState, chosen: dict) -> dict[str, str]:
    """고른 경험의 원문 ID와 그 경험의 ID."""
    selection_id = chosen["id"].removeprefix(CHOSEN_CALL_PREFIX)
    return {
        source.source_id: str(source.location.get("candidate_id"))
        for source in state.sources
        if source.location.get("selection_id") == selection_id
    }


def chosen_scope_args(state: AgentState, args: dict) -> dict:
    """경험을 고른 뒤의 정리 호출을 고른 경험의 원문으로 제한한다.

    모델은 변경안이 거절되면 고르기 전 원문으로 다시 부르는 일이 잦다. 그대로 두면 선택을 또 묻거나
    고르지 않은 경험이 들어가고, 막기만 하면 저장이 빠진다. 그래서 서버가 남긴 호출에 거절 이유를 더해 쓴다.
    직접 수정한 변경안이 남아 있을 수 있으므로 끝났는지는 변경안이 아니라 정리 결과로 판단한다.
    """
    chosen, results = _chosen_call(state)
    if chosen is None or not results:
        return args
    refs = args.get("source_refs")
    allowed = _chosen_sources(state, chosen)
    in_scope = (
        isinstance(refs, (list, tuple))
        and bool(refs)
        and all(isinstance(ref, str) and ref in allowed for ref in refs)
    )
    reasons = [
        str(result.get("message"))
        if result.get("status") == "error"
        else retryable_plan_reason(result)
        for result in results
    ]
    if not in_scope and None in reasons:
        raise ToolDispatchError(
            "selection_already_resolved",
            "경험 선택과 정리가 끝났습니다. 다시 정리하거나 선택을 요청하지 말고 처리 결과를 안내하세요.",
        )
    if len(results) >= MAX_CHOSEN_ATTEMPTS:
        raise ToolDispatchError(
            "selection_not_organized",
            "고른 경험을 더 정리할 수 없습니다. 다시 시도하지 말고 저장되는 내용과 정리하지 못한 이유만 안내하세요.",
        )
    if in_scope:
        return args
    instruction = (
        f"{chosen['args']['instruction']}\n"
        f"지난 변경안은 아래 이유로 거절됐습니다. 그 부분을 고쳐 정리합니다.\n{reasons[-1]}"
    )
    return {**chosen["args"], "instruction": instruction}


def with_chosen_notice(state: AgentState, result: ToolResult) -> ToolResult:
    """고른 뒤의 정리 결과에 사용자가 직접 고른 경험임을 적는다."""
    if _chosen_call(state)[0] is None or result.draft is None:
        return result
    notices = [*(result.data.get("notices") or ()), _CHOSEN_NOTICE]
    return result.model_copy(update={"data": {**result.data, "notices": notices}})


def check_chosen_kept(state: AgentState, args: dict) -> None:
    """고른 경험의 변경안을 통째로 빼는 보정을 막는다.

    고른 뒤에는 사용자의 새 말이 없으므로, 고른 경험을 모두 빼는 것은 사용자가 시킨 일이 아니다.
    """
    removed = args.get("remove_item_ids")
    chosen, _ = _chosen_call(state)
    if chosen is None or args.get("action") != "revise_draft" or not isinstance(removed, list):
        return
    owners = _chosen_sources(state, chosen)
    before: set[str] = set()
    after: set[str] = set()
    for item in state.draft.items:
        refs = item.get("source_refs")
        used = {owners[ref] for ref in refs if ref in owners} if isinstance(refs, list) else set()
        before |= used
        if item["item_id"] not in removed:
            after |= used
    if before - after:
        raise ToolDispatchError(
            "chosen_experience_removed",
            "사용자가 선택 화면에서 직접 고른 경험이라 변경안에서 모두 뺄 수 없습니다. "
            "변경안을 그대로 두고 정리한 결과를 안내하세요.",
        )


__all__ = [
    "check_chosen_kept",
    "chosen_scope_args",
    "overlapping_candidates",
    "retryable_plan_reason",
    "selection_resume_values",
    "waiting_selection",
    "with_chosen_notice",
]
