"""프로그램 설명: 현재 활동 블록과 하위 트리의 이동 변경안 작성

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 기존 변경안을 반영한 이동 위치·깊이 검사 [FO-254] |
"""

from dataclasses import dataclass

from pydantic import JsonValue

from features.experience_agent.agent.state import DraftState
from features.experience_agent.config import MAX_BLOCK_LEVEL
from features.experience_agent.integrations.contracts import CommitMoveItem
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


@dataclass
class _Node:
    parent: str | None
    level: int
    kind: str
    children: list[str]
    created: bool = False


class _Tree:
    """저장 순서대로 변경안을 적용한 임시 트리다."""

    def __init__(self, blocks: dict[str, MapBlockRow]):
        self.nodes = {
            key: _Node(row.parent_id, row.level, row.kind, []) for key, row in blocks.items()
        }
        for row in sorted(blocks.values(), key=lambda block: (block.position, int(block.block_id))):
            if row.parent_id in self.nodes:
                self.nodes[row.parent_id].children.append(row.block_id)
        self.created: dict[str, str] = {}
        self.moved: set[str] = set()

    def subtree(self, key: str) -> list[str]:
        found, pending = [], [key]
        while pending:
            current = pending.pop()
            found.append(current)
            pending.extend(reversed(self.nodes[current].children))
        return found

    def insert(self, siblings: list[str], key: str, placement: object, after: object) -> None:
        if placement in (None, "last") and after is None:
            index = len(siblings)
        elif placement == "first" and after is None:
            index = 0
        elif placement in (None, "after") and isinstance(after, str) and after in siblings:
            index = siblings.index(after) + 1
        else:
            raise ToolDispatchError(
                "invalid_placement", "기준 블록은 도착 부모의 다른 자식이어야 합니다."
            )
        siblings.insert(index, key)

    def position(
        self, target: str, parent: str, placement: object, after: object
    ) -> dict[str, JsonValue]:
        """현재 트리의 위치와 요청한 위치가 일치하는지 쓰기 없이 확인한다."""
        node = self.nodes.get(target)
        if node is None:
            return {
                "target_present": False,
                "parent_id": None,
                "siblings": [],
                "matches_request": None,
            }
        current = self.nodes.get(node.parent) if node.parent else None
        siblings = list(current.children) if current else []
        matches = False
        destination = self.nodes.get(parent)
        if destination is not None and node.parent == parent:
            desired = [key for key in destination.children if key != target]
            try:
                self.insert(desired, target, placement, after)
                matches = desired == siblings
            except ToolDispatchError:
                pass
        return {
            "target_present": True,
            "parent_id": node.parent,
            "siblings": siblings,
            "matches_request": matches,
        }

    def move(
        self,
        target: str,
        parent: str,
        placement: object,
        after: object,
        *,
        allow_unchanged: bool = False,
    ) -> tuple[list[str], list[str]]:
        if target not in self.nodes or parent not in self.nodes:
            raise ToolDispatchError("unknown_block", "이동 대상과 도착 부모를 다시 확인해 주세요.")
        node, destination = self.nodes[target], self.nodes[parent]
        if node.level == 2:
            raise ToolDispatchError("activity_move_forbidden", "활동 자체는 이동할 수 없습니다.")
        if node.kind.startswith("SECTION_"):
            raise ToolDispatchError("protected_category", "기본 카테고리는 이동할 수 없습니다.")
        if node.kind != "CONTENT" or node.created or node.parent not in self.nodes:
            raise ToolDispatchError("invalid_move_target", "이동할 수 없는 블록입니다.")
        subtree = self.subtree(target)
        if parent in subtree:
            raise ToolDispatchError(
                "move_into_self", "자기 자신이나 하위 블록 아래로 옮길 수 없습니다."
            )
        if not (destination.kind == "EXPERIENCE" and destination.level == 2) and not (
            (destination.kind.startswith("SECTION_") or destination.kind == "CONTENT")
            and destination.level < MAX_BLOCK_LEVEL
        ):
            raise ToolDispatchError("invalid_destination", "도착 부모에 블록을 놓을 수 없습니다.")
        if any(self.nodes[key].kind.startswith("SECTION_") for key in subtree):
            raise ToolDispatchError("protected_descendant", "이동 범위에 보호된 블록이 있습니다.")
        delta = destination.level + 1 - node.level
        if max(self.nodes[key].level for key in subtree) + delta > MAX_BLOCK_LEVEL:
            raise ToolDispatchError(
                "max_depth_exceeded", "하위 블록까지 이동 후 최대 5단계여야 합니다."
            )
        before = list(self.nodes[node.parent].children)
        old_parent = node.parent
        after_siblings = [key for key in destination.children if key != target]
        self.insert(after_siblings, target, placement, after)
        unchanged = old_parent == parent and before == after_siblings
        if target in self.moved and not (allow_unchanged and unchanged):
            raise ToolDispatchError(
                "already_moved", "이미 이동 예정인 블록입니다. 기존 이동안을 먼저 확인해 주세요."
            )
        if old_parent != parent:
            self.nodes[old_parent].children.remove(target)
        destination.children = after_siblings
        node.parent = parent
        for key in subtree:
            self.nodes[key].level += delta
        self.moved.add(target)
        return before, list(after_siblings)

    def apply(self, item: dict) -> None:
        action = item.get("action")
        if action == "add":
            parent = item.get("parent_id") or self.created.get(item.get("parent_item_id"))
            if not isinstance(parent, str) or parent not in self.nodes:
                raise ToolDispatchError("invalid_draft", "기존 추가 작업의 부모를 확인해 주세요.")
            item_id = item["item_id"]
            key = f"temporary:{item_id}"
            section = item.get("section_kind")
            kind = f"SECTION_{section}" if isinstance(section, str) else "CONTENT"
            self.nodes[key] = _Node(parent, self.nodes[parent].level + 1, kind, [], True)
            self.insert(
                self.nodes[parent].children, key, item.get("placement"), item.get("after_id")
            )
            self.created[item_id] = key
        elif action == "delete":
            target = item.get("target_id")
            if not isinstance(target, str) or target not in self.nodes:
                raise ToolDispatchError("invalid_draft", "기존 삭제 작업의 대상을 확인해 주세요.")
            parent = self.nodes[target].parent
            if parent not in self.nodes:
                raise ToolDispatchError("invalid_draft", "기존 삭제 작업의 부모를 확인해 주세요.")
            self.nodes[parent].children.remove(target)
            for key in self.subtree(target):
                del self.nodes[key]
        elif action == "move":
            target = item.get("target_id")
            parent = item.get("parent_id") or self.created.get(item.get("parent_item_id"))
            if not isinstance(target, str) or not isinstance(parent, str):
                raise ToolDispatchError("invalid_draft", "기존 이동 작업의 대상을 확인해 주세요.")
            self.move(target, parent, item.get("placement"), item.get("after_id"))
        elif action != "update":
            raise ToolDispatchError("invalid_draft", "기존 변경안의 작업을 확인해 주세요.")


def stage_block_move(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """명시적 요청과 현재 변경안의 트리를 확인해 이동만 준비한다."""
    if arguments.action != "move":
        raise ToolDispatchError("invalid_action", "블록 이동 요청이 아닙니다.")
    checked = validate_edit(arguments, context, snapshot)
    target, parent = arguments.target_id, arguments.parent_id
    if target is None or parent is None:
        raise ToolDispatchError("invalid_tool_input", "이동 대상과 도착 부모를 확인해 주세요.")
    stored_tree = _Tree(dict(checked.blocks))
    stored_position = stored_tree.position(target, parent, arguments.placement, arguments.after_id)
    tree = _Tree(dict(checked.blocks))
    for item in context.draft.items:
        tree.apply(item)
    if checked.replayed:
        current_position = tree.position(target, parent, arguments.placement, arguments.after_id)
        if current_position["target_present"] is False:
            note = "현재 변경안에서 대상이 삭제 예정입니다. 저장된 위치와 구분해 확인하세요."
        elif current_position["matches_request"] is False:
            note = "현재 변경안의 위치는 요청한 위치와 다릅니다. 이전 처리 결과로 단정하지 마세요."
        elif stored_position["matches_request"] is False:
            note = "변경안을 적용하면 요청한 위치가 됩니다. 실제 저장은 아직 확인되지 않았습니다."
        else:
            note = "읽은 저장 위치와 현재 변경안의 위치가 모두 요청과 같습니다."
        return ToolResult(
            data={
                "status": "already_processed",
                "item_id": checked.item_id,
                "item_present": checked.item_still_present,
                "item_unchanged": checked.item_unchanged,
                "stored_position": stored_position,
                "draft_position": current_position,
                "position_note": note,
            }
        )
    if target not in tree.nodes or parent not in tree.nodes:
        raise ToolDispatchError(
            "target_pending_delete", "삭제 예정인 블록은 이동에 사용할 수 없습니다."
        )
    old_parent = tree.nodes[target].parent
    before, after = tree.move(
        target, parent, arguments.placement, arguments.after_id, allow_unchanged=True
    )
    unchanged = old_parent == parent and before == after
    status = (
        "already_staged"
        if unchanged and stored_position["matches_request"] is False
        else "unchanged"
        if unchanged
        else "staged"
    )
    items = list(context.draft.items)
    if not unchanged:
        change = CommitMoveItem(
            item_id=checked.item_id,
            target_id=target,
            parent_id=parent,
            placement=arguments.placement,
            after_id=arguments.after_id,
            explicit_request=arguments.explicit_request,
        ).model_dump(mode="json", exclude_none=True)
        items.append(change)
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
            "item_id": None if unchanged else checked.item_id,
            "target_id": target,
            "before_parent_id": old_parent,
            "after_parent_id": parent,
            "before_siblings": before,
            "after_siblings": after,
            "stored_position": stored_position,
            "draft_position": tree.position(
                target, parent, arguments.placement, arguments.after_id
            ),
            "position_note": (
                "변경안을 적용하면 요청한 위치가 됩니다. 실제 저장은 아직 확인되지 않았습니다."
                if status == "already_staged"
                else "저장된 위치와 변경안의 위치가 요청과 같습니다."
                if status == "unchanged"
                else "이동 변경안을 준비했습니다. 답변 뒤 서버가 자동 저장하니 반영 여부를 묻지 마세요."
            ),
        },
        draft=draft,
    )
