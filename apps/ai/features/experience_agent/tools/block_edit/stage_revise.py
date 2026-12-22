"""프로그램 설명: 저장 전 변경안의 작업 제외·교체(revise_draft)

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 변경안 버전·의존성·바꿀 수 있는 필드·원문 숫자 확인 뒤 제외·교체하고 전체 변경안 재검증 [FO-254] |
| 2026.12.22 | 최진혁 | 앞선 호출 기록 보존, placement 생략 시 after_id 유지 [FO-254] |
| 2026.12.22 | 최진혁 | 고친 작업의 새 지문을 보정 호출 기록에 남겨 이후 정리 대상 확인에 사용 [FO-254] |

## 역할

사용자가 저장 전 변경안을 손볼 때 쓴다. 예: "두 번째 건 빼줘", "결과 문장은 이렇게 바꿔줘".
- 제외: 그 작업을 부모로 쓰는(parent_item_id) 작업이 남으면 거절한다. 함께 빼야 할 ID를 알려 준다.
- 교체: 같은 작업 ID를 유지하고 문장(content)·위치(placement·after_id)만 바꾼다.
  대상·부모·칸·요청 근거는 바꿀 수 없다. 삭제 작업은 교체하지 않고 제외한다.
- 새 문장의 숫자·영문 이름은 원래 문장·현재 사용자 원문·기존 블록 내용에 있어야 한다.
- 바꾼 뒤 변경안 전체를 현재 활동 트리에 차례로 적용해 구조를 다시 검사한다.
"""

from pydantic import ValidationError

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import (
    CommitAddItem,
    CommitMoveItem,
    CommitUpdateItem,
)
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools.block_edit.stage_move import _Tree
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import (
    _fingerprint,
    record_edit_call,
    validate_edit,
)
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.experience_organize.planning.fact_guard import (
    unsupported_tokens,
)

# 작업별로 교체에서 바꿀 수 있는 필드. 나머지(대상·부모·칸·근거)는 원래 값과 같아야 한다.
_MUTABLE = {
    "add": ("content", "placement", "after_id"),
    "update": ("content",),
    "move": ("placement", "after_id"),
}
_MODELS = {"add": CommitAddItem, "update": CommitUpdateItem, "move": CommitMoveItem}


def _length(text: str) -> int:
    return len(text.encode("utf-16-le")) // 2


def _dependents(items: list[dict], item_id: str) -> list[str]:
    """parent_item_id로 이 작업에 기대는 작업 ID(하위까지)."""
    found: list[str] = []
    pending = [item_id]
    while pending:
        parent = pending.pop()
        for item in items:
            if item.get("parent_item_id") == parent and item["item_id"] not in found:
                found.append(item["item_id"])
                pending.append(item["item_id"])
    return found


def _replace(
    original: dict, replacement: dict, context: ToolExecutionContext, snapshot_contents: dict
) -> dict:
    item_id = original["item_id"]
    action = original.get("action")
    if action not in _MODELS:
        raise ToolDispatchError(
            "replace_not_allowed",
            f"{item_id}는 교체할 수 없습니다. 빼려면 remove_item_ids를 쓰세요.",
        )
    if replacement.get("item_id", item_id) != item_id:
        raise ToolDispatchError("immutable_field", f"{item_id}의 작업 ID는 바꿀 수 없습니다.")
    for key, value in replacement.items():
        if key in (*_MUTABLE[action], "item_id"):
            continue
        if value != original.get(key):
            raise ToolDispatchError(
                "immutable_field",
                f"{item_id}의 {key}는 바꿀 수 없습니다. 문장·위치만 바꾸고 나머지는 새 요청으로 처리하세요.",
            )
    merged = dict(original)
    for key in _MUTABLE[action]:
        if key in replacement:
            if replacement[key] is None:
                merged.pop(key, None)
            else:
                merged[key] = replacement[key]
    # placement를 생략(None)하고 after_id만 주는 형식도 허용되므로 first·last에서만 기준을 지운다.
    if replacement.get("placement") in ("first", "last"):
        merged.pop("after_id", None)
    content = merged.get("content")
    if action == "add" and merged.get("section_kind") is not None and content is not None:
        raise ToolDispatchError("immutable_field", "기본 카테고리에는 문장을 넣을 수 없습니다.")
    if "content" in replacement and action in ("add", "update"):
        if not (isinstance(content, str) and content.strip()):
            raise ToolDispatchError("content_required", f"{item_id}의 새 문장이 필요합니다.")
        limit = 20 if original.get("target_id") == context.request.activity_id else 500
        if _length(content) > limit:
            raise ToolDispatchError("content_too_long", f"새 문장은 {limit}자 이내여야 합니다.")
        allowed = [
            str(original.get("content") or ""),
            context.request.user_message or "",
            snapshot_contents.get(str(original.get("target_id")), ""),
        ]
        if unsupported_tokens(content, allowed):
            raise ToolDispatchError(
                "unsupported_text",
                "원래 문장과 사용자 원문에 없는 숫자·이름은 넣을 수 없습니다.",
            )
    model = _MODELS[action]
    try:
        model.model_validate({k: v for k, v in merged.items() if k in model.model_fields})
    except ValidationError:
        raise ToolDispatchError(
            "invalid_replacement", f"{item_id}의 새 작업 형식이 올바르지 않습니다."
        ) from None
    return merged


def stage_draft_revise(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """저장 전 변경안에서 작업을 빼거나 문장·위치를 바꾸고 전체를 다시 검사한다."""
    if arguments.action != "revise_draft":
        raise ToolDispatchError("invalid_action", "변경안 보정 요청이 아닙니다.")
    checked = validate_edit(arguments, context, snapshot)
    if checked.replayed:
        return ToolResult(
            data={
                "status": "already_processed",
                "item_id": checked.item_id,
                "draft_version": context.draft.version,
            }
        )
    items = [dict(item) for item in context.draft.items]
    by_id = {item["item_id"]: item for item in items}
    wanted = (*arguments.replace_item_ids, *arguments.remove_item_ids)
    unknown = [item_id for item_id in wanted if item_id not in by_id]
    if unknown:
        raise ToolDispatchError(
            "unknown_item",
            f"변경안에 없는 작업입니다: {', '.join(unknown)}. revise_draft는 이번 요청 변경안의 "
            "item_id만 받습니다. 맵 블록 내용 수정은 action=update를 쓰세요.",
        )

    removed = set(arguments.remove_item_ids)
    for item_id in arguments.remove_item_ids:
        left = [dep for dep in _dependents(items, item_id) if dep not in removed]
        if left:
            raise ToolDispatchError(
                "draft_dependency_conflict",
                f"{item_id}를 빼려면 그 아래 작업도 함께 빼야 합니다: {', '.join(left)}",
            )

    contents = {block.block_id: block.content or "" for block in snapshot.blocks}
    replaced: list[dict] = []
    for item_id, replacement in zip(
        arguments.replace_item_ids, arguments.replacement_items, strict=True
    ):
        new = _replace(by_id[item_id], dict(replacement), context, contents)
        replaced.append(
            {
                "item_id": item_id,
                "before": by_id[item_id].get("content"),
                "after": new.get("content"),
            }
        )
        by_id[item_id] = new
    revised = [by_id[item["item_id"]] for item in items if item["item_id"] not in removed]

    # 바꾼 변경안 전체를 현재 활동에 저장 순서대로 적용해 구조를 다시 검사한다.
    tree = _Tree(dict(checked.blocks))
    for item in revised:
        tree.apply(item)

    # 앞선 호출 기록(edit_call_receipts)은 바꾸지 않는다. 고친 작업을 같은 호출로 다시 부르면
    # item_unchanged=false로 보정된 사실을 알린다. 고친 뒤 지문은 이번 보정 기록에 따로 남겨
    # 블록 편집으로 만든 작업(예: 새 카테고리)을 이후에도 같은 작업으로 확인할 수 있게 한다.
    draft = DraftState.model_validate(
        {
            **context.draft.model_dump(mode="json"),
            "version": context.draft.version + 1,
            "items": revised,
        }
    )
    draft = record_edit_call(
        draft,
        checked,
        {entry["item_id"]: _fingerprint(by_id[entry["item_id"]]) for entry in replaced},
    )
    return ToolResult(
        data={
            "status": "revised",
            "removed_item_ids": list(arguments.remove_item_ids),
            "replaced": replaced,
            "draft_version": draft.version,
            "remaining_items": len(revised),
            "note": (
                "저장 전 변경안을 고쳤습니다. 답변 뒤 서버가 자동 저장하니 반영 여부를 묻지 마세요."
                if revised
                else "변경안의 작업을 모두 뺐습니다. 이번 요청에서는 저장할 내용이 없습니다."
            ),
        },
        draft=draft,
    )
