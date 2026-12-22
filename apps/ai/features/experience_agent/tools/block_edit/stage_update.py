"""프로그램 설명: 현재 활동 이름과 블록 내용의 저장 전 변경안 작성

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 활동명·수정 가능한 내용 블록 변경안 및 중복 호출 처리 [FO-254] |

별도 모델 호출이나 실제 저장은 하지 않는다. 메인 에이전트가 완성한 문장과 서버의
현재 활동 스냅샷을 받아 변경안만 반환한다.
"""

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import CommitUpdateItem
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import record_edit_call, validate_edit
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)


def stage_activity_rename(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """현재 활동 이름을 검증한 뒤 저장 전 변경안에 넣는다."""
    if arguments.action != "rename_activity":
        raise ToolDispatchError("invalid_action", "활동 이름 변경 요청이 아닙니다.")
    return _stage_update(arguments, context, snapshot)


def stage_block_update(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """현재 활동의 수정 가능한 내용 블록을 저장 전 변경안에 넣는다."""
    if arguments.action != "update":
        raise ToolDispatchError("invalid_action", "블록 내용 수정 요청이 아닙니다.")
    return _stage_update(arguments, context, snapshot)


def _stage_update(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    checked = validate_edit(arguments, context, snapshot)
    if checked.replayed:
        return ToolResult(
            data={
                "status": "already_processed",
                "item_id": checked.item_id,
                "item_present": checked.item_still_present,
                "item_unchanged": checked.item_unchanged,
            }
        )

    target_id, content = arguments.target_id, arguments.content
    if target_id is None or content is None:
        raise ToolDispatchError("invalid_tool_input", "대상과 새 내용이 필요합니다.")
    target = checked.blocks[target_id]
    if arguments.action == "rename_activity":
        if target.kind != "EXPERIENCE" or target.level != 2:
            raise ToolDispatchError("invalid_activity", "현재 활동 이름을 확인하지 못했습니다.")
    elif target_id == context.request.activity_id or target.level == 2:
        raise ToolDispatchError(
            "activity_update_forbidden", "활동 이름 변경을 별도로 요청해 주세요."
        )
    elif target.kind.startswith("SECTION_"):
        raise ToolDispatchError("protected_category", "기본 카테고리 이름은 수정할 수 없습니다.")
    elif target.kind != "CONTENT" or not target.is_text_editable:
        raise ToolDispatchError("not_editable", "수정할 수 없는 블록입니다.")

    # 삭제 예정인 블록 또는 그 하위를 수정하지 않는다.
    ancestors = {target_id}
    node = target
    while node.block_id != context.request.activity_id:
        node = checked.blocks[node.parent_id]
        ancestors.add(node.block_id)
    if any(
        item.get("action") == "delete" and item.get("target_id") in ancestors
        for item in context.draft.items
    ):
        raise ToolDispatchError("target_pending_delete", "삭제 예정인 블록은 수정할 수 없습니다.")

    items = list(context.draft.items)
    previous = [
        item
        for item in items
        if item.get("action") == "update" and item.get("target_id") == target_id
    ]
    if len(previous) > 1:
        raise ToolDispatchError("invalid_draft", "같은 블록의 기존 수정이 여러 개입니다.")
    old_item = previous[0] if previous else None
    before = old_item.get("content") if old_item else target.content
    if old_item and any(item.get("parent_item_id") == old_item["item_id"] for item in items):
        raise ToolDispatchError(
            "draft_dependency_conflict", "기존 변경을 참조하는 작업을 먼저 확인해 주세요."
        )

    # 같은 값이면 추가하지 않고, 원래 값으로 되돌린 경우 저장 전 수정만 제외한다.
    if content == before:
        status = "unchanged"
    elif content == target.content:
        items.remove(old_item)
        status = "unstaged"
    else:
        change = CommitUpdateItem(
            item_id=checked.item_id,
            target_id=target_id,
            content=content,
            explicit_request=arguments.explicit_request,
        ).model_dump(mode="json", exclude_none=True)
        if old_item:
            items[items.index(old_item)] = change
        else:
            items.append(change)
        status = "staged"

    draft = DraftState.model_validate(
        {
            **context.draft.model_dump(mode="json"),
            "version": context.draft.version + 1,
            "items": items,
        }
    )
    draft = record_edit_call(draft, checked)
    return ToolResult(
        data={
            "status": status,
            "item_id": checked.item_id if status == "staged" else None,
            "target_id": target_id,
            "before": before,
            "after": content,
        },
        draft=draft,
    )
