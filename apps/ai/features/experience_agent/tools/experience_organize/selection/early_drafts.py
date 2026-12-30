"""프로그램 설명: 경험을 고르기 전에 만든 변경안 빼기

AI가 경험을 하나씩 나눠 정리하면 선택 목록을 띄우기 전에 만든 변경안이 남는다.
고르지 않은 경험이 저장되지 않도록 목록과 같은 원문에서 만든 변경안을 빼고,
고른 경험은 뒤에서 다시 정리한다. 직접 부탁한 편집과 다른 원문의 정리는 그대로 둔다.

작성자: 최진혁
최초 작성일: 2026.12.30
"""

import json
from collections.abc import Mapping, Sequence

from langchain_core.messages import ToolMessage, messages_from_dict, messages_to_dict
from pydantic import JsonValue

from features.experience_agent.agent.state import AgentState, DraftState, SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import ExperienceSelection
from features.experience_agent.tools.experience_organize.planning.reconcile import latest_update
from features.experience_agent.tools.experience_organize.sources.context import _origin

TOOL_NAME = "experience_organize"
EXCLUDED_STATUS = "excluded_by_selection"
_EXCLUDED_NOTICE = (
    "사용자가 경험을 고르기 전에 만든 변경안이라 뺐습니다. 저장되지 않으니 정리했다고 답하지 마세요. "
    "고른 경험은 뒤에 나오는 정리 결과로 답하세요."
)

Item = dict[str, JsonValue]
Root = tuple[str, str]


def _root(ref: JsonValue, sources: Mapping[str, SourceEvidence]) -> Root | None:
    """원문 참조가 나온 메시지·파일. 인용은 잘라 낸 원래 원문까지 따라간다."""
    source = sources.get(str(ref))
    if source is None:
        return None
    original = sources.get(str(source.location.get("source_ref")))
    return _origin(original or source)[0]


def _roots(item: Item, sources: Mapping[str, SourceEvidence]) -> set[Root | None]:
    refs = item.get("source_refs")
    return {_root(ref, sources) for ref in refs} if isinstance(refs, list | tuple) else set()


def _payload(message: ToolMessage) -> dict:
    try:
        value = json.loads(message.content)
    except (TypeError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def _earlier_update(
    messages: Sequence, item: Item, sources: Mapping[str, SourceEvidence], roots: set[Root]
) -> Item | None:
    """정리가 덮어쓴, 같은 블록의 앞선 수정. 직접 부탁한 수정을 잃지 않게 되돌린다."""
    for message in reversed(messages):
        draft = _payload(message).get("draft") if isinstance(message, ToolMessage) else None
        if not isinstance(draft, dict):
            continue
        found = latest_update(draft.get("items") or (), str(item.get("target_id")))
        # 정리하기 직전에 없던 수정은 사용자가 취소한 것이라 더 앞에서 찾지 않는다.
        if found is None or not _roots(found, sources) & roots:
            return found
    return None


def _kept_items(
    state: AgentState, messages: Sequence, sources: Mapping[str, SourceEvidence], roots: set[Root]
) -> list[Item]:
    kept: dict[str, Item] = {}
    for item in state.draft.items:
        used = _roots(item, sources)
        if item.get("action") == "update" and used & roots:
            earlier = _earlier_update(messages, item, sources, roots)
            if earlier is not None:
                kept[str(earlier["item_id"])] = earlier
        elif not used or used - roots:
            kept[str(item["item_id"])] = item
    # 남는 작업이 부모로 쓰는 작업은 함께 남겨 저장할 수 없는 변경안이 되지 않게 한다.
    by_id = {str(item["item_id"]): item for item in state.draft.items}
    parents = [item.get("parent_item_id") for item in kept.values()]
    while parents:
        parent = by_id.get(str(parents.pop()))
        if parent is not None and str(parent["item_id"]) not in kept:
            kept[str(parent["item_id"])] = parent
            parents.append(parent.get("parent_item_id"))
    order = {item_id: index for index, item_id in enumerate(by_id)}
    return sorted(kept.values(), key=lambda item: order.get(str(item["item_id"]), len(order)))


def _hide_excluded(
    messages: Sequence, sources: Mapping[str, SourceEvidence], roots: set[Root]
) -> list:
    """뺀 정리 결과를 AI가 저장된 것으로 답하지 않도록 바꿔 적는다."""
    result = []
    for message in messages:
        if isinstance(message, ToolMessage) and message.name == TOOL_NAME:
            data = _payload(message).get("data")
            plan = data.get("plan") if isinstance(data, dict) else None
            items = plan.get("items") if isinstance(plan, dict) else None
            if items and all(
                _roots(item, sources) and _roots(item, sources) <= roots for item in items
            ):
                content = {
                    "status": "ok",
                    "data": {"status": EXCLUDED_STATUS, "notices": [_EXCLUDED_NOTICE]},
                    "sources": [],
                    "draft": None,
                }
                message = message.model_copy(
                    update={"content": json.dumps(content, ensure_ascii=False)}
                )
        result.append(message)
    return result


def exclude_early_drafts(
    state: AgentState, selection: ExperienceSelection
) -> tuple[DraftState, list[dict]]:
    """선택 목록과 같은 원문에서 미리 만든 변경안을 뺀 변경안과 도구 기록."""
    sources = {source.source_id: source for source in state.sources}
    refs = {span.source_ref for c in selection.candidates for span in c.source_spans}
    roots = {root for ref in refs if (root := _root(ref, sources)) is not None}
    messages = messages_from_dict(list(state.tool_messages))
    items = _kept_items(state, messages, sources, roots)
    if items == list(state.draft.items):
        return state.draft, list(state.tool_messages)
    draft = DraftState(
        version=state.draft.version + 1,
        items=tuple(items),
        edit_call_receipts=state.draft.edit_call_receipts,
    )
    return draft, messages_to_dict(_hide_excluded(messages, sources, roots))


__all__ = ["EXCLUDED_STATUS", "exclude_early_drafts"]
