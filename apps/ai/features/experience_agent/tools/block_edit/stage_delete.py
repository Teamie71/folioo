"""프로그램 설명: 현재 활동의 블록과 하위 트리 삭제 변경안 작성

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 삭제 트리·보호 대상·기존 변경안 충돌 검사 [FO-254] |

실제 맵은 건드리지 않고 메인 서버의 일괄 저장에 전달할 삭제 작업만 준비한다.
"""

from collections import defaultdict

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import CommitDeleteItem
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import record_edit_call, validate_edit
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)


def _subtree(target_id: str, blocks: dict[str, MapBlockRow]) -> list[MapBlockRow]:
    children: dict[str, list[MapBlockRow]] = defaultdict(list)
    for block in blocks.values():
        if block.parent_id in blocks:
            children[block.parent_id].append(block)
    for rows in children.values():
        rows.sort(key=lambda row: (row.position, int(row.block_id)))
    result: list[MapBlockRow] = []
    pending = [blocks[target_id]]
    while pending:
        block = pending.pop()
        result.append(block)
        pending.extend(reversed(children[block.block_id]))
    return result


def _ancestors(target_id: str, blocks: dict[str, MapBlockRow], activity_id: str) -> set[str]:
    result = {target_id}
    node = blocks[target_id]
    while node.block_id != activity_id:
        node = blocks[node.parent_id]
        result.add(node.block_id)
    return result


def stage_block_delete(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """명시적 요청과 전체 하위 트리를 확인하고 삭제를 변경안에 넣는다."""
    if arguments.action != "delete":
        raise ToolDispatchError("invalid_action", "블록 삭제 요청이 아닙니다.")
    checked = validate_edit(arguments, context, snapshot)
    target_id = arguments.target_id
    if target_id is None:
        raise ToolDispatchError("invalid_tool_input", "삭제 대상을 확인해 주세요.")
    blocks = dict(checked.blocks)
    ancestors = _ancestors(target_id, blocks, context.request.activity_id)
    if checked.replayed:
        covering = next(
            (
                item
                for item in context.draft.items
                if item.get("action") == "delete" and item.get("target_id") in ancestors
            ),
            None,
        )
        return ToolResult(
            data={
                "status": "already_processed",
                "item_id": checked.item_id,
                "item_present": checked.item_still_present,
                "item_unchanged": checked.item_unchanged,
                "target_pending_delete": covering is not None,
                "covering_item_id": covering["item_id"] if covering is not None else None,
            }
        )
    target = blocks[target_id]
    if target_id == context.request.activity_id or target.level == 2:
        raise ToolDispatchError("activity_delete_forbidden", "활동 자체는 삭제할 수 없습니다.")
    if target.kind.startswith("SECTION_"):
        raise ToolDispatchError("protected_category", "기본 카테고리는 삭제할 수 없습니다.")
    if target.kind != "CONTENT" or not target.is_deletable:
        raise ToolDispatchError("not_deletable", "삭제할 수 없는 블록입니다.")

    subtree = _subtree(target_id, blocks)
    if any(block.kind.startswith("SECTION_") or not block.is_deletable for block in subtree):
        raise ToolDispatchError("protected_descendant", "삭제 범위에 보호된 블록이 있습니다.")
    subtree_ids = {block.block_id for block in subtree}
    items = list(context.draft.items)

    # 이동에 얽힌 삭제는 메인 서버의 복원 순서와 충돌한다. 효과적인 트리는 이동 단계에서 처리한다.
    for item in items:
        if item.get("action") == "move" and (
            item.get("target_id") in subtree_ids | ancestors
            or item.get("parent_id") in subtree_ids
            or item.get("after_id") in subtree_ids
            or item.get("parent_item_id") is not None
        ):
            raise ToolDispatchError(
                "draft_move_conflict", "삭제 범위와 이동 작업을 함께 확인해 주세요."
            )

    # 같은 요청에서 추가할 블록이 삭제 범위에 있으면 서버에서 되돌리기 정합성을 보장할 수 없다.
    if any(item.get("action") == "add" and item.get("parent_id") in subtree_ids for item in items):
        raise ToolDispatchError(
            "draft_add_conflict", "삭제 범위에 추가할 예정인 블록을 먼저 확인해 주세요."
        )

    existing_cover = next(
        (
            item
            for item in items
            if item.get("action") == "delete" and item.get("target_id") in ancestors
        ),
        None,
    )
    removed = []
    if existing_cover is None:
        removed = [
            item
            for item in items
            if item.get("action") in ("update", "delete") and item.get("target_id") in subtree_ids
        ]
        removed_ids = {item["item_id"] for item in removed}
        if any(item.get("parent_item_id") in removed_ids for item in items):
            raise ToolDispatchError(
                "draft_dependency_conflict", "삭제 범위의 변경을 참조하는 작업이 있습니다."
            )
        items = [item for item in items if item.get("item_id") not in removed_ids]
        change = CommitDeleteItem(
            item_id=checked.item_id,
            target_id=target_id,
            explicit_request=arguments.explicit_request,
        ).model_dump(mode="json", exclude_none=True)
        items.append(change)
    else:
        removed_ids = set()

    updates = {
        str(item["target_id"]): item.get("content")
        for item in removed
        if item.get("action") == "update"
    }
    deleted = [
        {
            "block_id": block.block_id,
            "parent_id": block.parent_id,
            "level": block.level,
            "kind": block.kind,
            "content": updates.get(block.block_id, block.content),
        }
        for block in subtree
    ]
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
            "status": "staged" if existing_cover is None else "already_staged",
            "item_id": checked.item_id if existing_cover is None else existing_cover["item_id"],
            "deleted_blocks": deleted,
            "superseded_item_ids": sorted(removed_ids),
        },
        draft=draft,
    )
