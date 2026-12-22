"""프로그램 설명: 경험 선택 제출 뒤 실행을 이어가기 위한 상태 변경

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 선택 재개 시 기존 사용자 카테고리 보존 [FO-253] |
| 2026.12.21 | 최진혁 | 선택한 경험 원문 묶음 추가·선택 대기 종료·선택 원문 정리 호출 기록, 겹침 거절 사유 [FO-252] |
| 2026.12.22 | 최진혁 | 선택 재개 시 사용자 카테고리 대상 보존 [FO-254] |

선택 확보(claim_waiting_selection)와 실행 재개는 실행기가 맡는다. 여기서는 checkpoint에
넣을 값만 만든다. 이어서 실행하면 도구 단계가 선택 원문으로 experience_organize를 실행하고,
에이전트가 결과를 안내한 뒤 변경안을 저장한다.
"""

import json

from langchain_core.messages import AIMessage, ToolMessage, messages_from_dict, messages_to_dict
from pydantic import JsonValue

from features.experience_agent.agent.state import AgentState, SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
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


def selection_resume_values(
    state: AgentState,
    selection: ExperienceSelection,
    prepared: SelectedSources,
) -> dict[str, JsonValue]:
    """선택 원문을 상태에 더하고 선택 대기를 끝낸 뒤, 그 원문으로 정리하는 호출을 남긴다.

    as_node="agent"로 넣으면 다음 단계는 도구 실행이다. 모델 호출 한 번을 아끼고,
    고른 경험만 정리하도록 원문 참조를 서버가 정한다.
    """
    known = {source.source_id: source for source in state.sources}
    for source in prepared.sources:
        if source.source_id in known and known[source.source_id] != source:
            raise ValueError("같은 원문 참조에 서로 다른 내용이 있습니다.")
        known[source.source_id] = source
    quotes = [
        source.source_id
        for source in prepared.sources
        if source.location.get("role", QUOTE_ROLE) == QUOTE_ROLE
    ]
    if not quotes:
        raise ValueError("선택한 경험의 인용이 없습니다.")
    call = AIMessage(
        content="",
        tool_calls=[
            {
                "id": f"selection-{selection.selection_id}",
                "name": TOOL_NAME,
                "args": {**_waiting_args(state), "source_refs": quotes},
            }
        ],
    )
    active = tuple(
        work
        for work in state.active_work
        if not (work.kind == "selection" and work.status == "active")
    )
    candidate = AgentState.model_validate(
        {
            **state.checkpoint_values(),
            "sources": [source.model_dump(mode="json") for source in known.values()],
            "active_work": [work.model_dump(mode="json") for work in active],
            "tool_messages": [*state.tool_messages, *messages_to_dict([call])],
            "phase": "working",
        }
    )
    values = candidate.checkpoint_values()
    return {key: values[key] for key in ("sources", "active_work", "tool_messages", "phase")}


__all__ = ["overlapping_candidates", "selection_resume_values", "waiting_selection"]
