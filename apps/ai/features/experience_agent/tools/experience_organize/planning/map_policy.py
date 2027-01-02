"""프로그램 설명: 변경안이 경험맵·템플릿 규칙에 맞는지 검사

메인 서버는 같은 카테고리 중복·5단계·500자만 확인하므로 템플릿 배치 규칙은 여기서 저장 전에 막는다.

- 메인 서버는 slot_id를 저장하지 않고 그 칸의 작성 안내 문구(placeholder)만 복사한다.
  문구는 칸마다 다르므로 정확히 하나의 칸과 같을 때만 그 칸으로 본다.
- 카테고리(level 3)는 활동 바로 아래에, 같은 종류는 하나만 둔다. 경험 정리는 사용자 카테고리를
  만들거나 이름을 바꾸지 않는다.
- 칸(slot)은 카탈로그에 있는 것만, 그 칸의 카테고리·단계와 맞는 자리에만 둔다.
- 하위 템플릿 칸(level 5)은 같은 카테고리의 앵커(level 4) 아래에만, 앵커 하나에는 템플릿 하나만 둔다.
- 경험 정리는 활동명·카테고리 이름을 수정하지 않는다. 앞서 검증된 블록 편집은 보존한다.

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2027.01.03

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2027.01.02 | 이상우 | 넣은 문장을 카테고리별로 알려 주는 조회 추가 [FO-293] |
| 2027.01.03 | 이상우 | 같은 요청에서 바꾼 카테고리 이름으로 안내 [FO-293] |
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Protocol

from pydantic import JsonValue

from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.agent.state import DraftState
from features.experience_agent.config import MAX_BLOCK_LEVEL, MAX_CONTENT_LENGTH
from features.experience_agent.integrations.contracts import SECTION_LABELS
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.integrations.map.templates import TemplateCatalog
from features.experience_agent.tools.block_edit.validation import is_recorded_edit
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.experience_organize.contracts import ExperiencePlan
from features.experience_agent.tools.experience_organize.planning.reconcile import (
    ReconcileError,
    plan_additions,
    staged_items,
)

ACTIVITY_LEVEL = 2
CATEGORY_LEVEL = 3
SECTION_PREFIX = "SECTION_"


@dataclass(frozen=True)
class SlotInfo:
    slot_id: str
    section_id: str
    template_id: str | None
    level: int
    is_anchor: bool
    placeholder: str
    example: str


@dataclass(frozen=True)
class PolicyIssue:
    item_id: str
    code: str


@dataclass
class _Node:
    level: int
    kind: str
    parent: str | None
    section: str | None
    slot: str | None
    content: str | None
    editable: bool
    deletable: bool


def catalog_slots(catalog: TemplateCatalog) -> dict[str, SlotInfo]:
    slots: dict[str, SlotInfo] = {}
    for section in catalog.sections:
        for slot in section.slots:
            slots[slot.slot_id] = SlotInfo(
                slot.slot_id,
                section.section_id,
                None,
                slot.level,
                slot.is_anchor,
                slot.placeholder,
                slot.example,
            )
        for template in section.templates:
            for slot in template.slots:
                slots[slot.slot_id] = SlotInfo(
                    slot.slot_id,
                    section.section_id,
                    template.template_id,
                    slot.level,
                    slot.is_anchor,
                    slot.placeholder,
                    slot.example,
                )
    return slots


def infer_slots(blocks: Sequence[MapBlockRow], catalog: TemplateCatalog) -> dict[str, str]:
    """작성 가이드 문구가 정확히 한 칸과 같은 블록만 그 칸으로 판별한다."""
    by_text: dict[str, list[str]] = {}
    for slot in catalog_slots(catalog).values():
        by_text.setdefault(slot.placeholder.strip(), []).append(slot.slot_id)
    found: dict[str, str] = {}
    for block in blocks:
        matches = by_text.get((block.placeholder or "").strip(), [])
        if block.level > CATEGORY_LEVEL and len(matches) == 1:
            found[block.block_id] = matches[0]
    return found


def _section_of(kind: str) -> str | None:
    return kind.removeprefix(SECTION_PREFIX) if kind.startswith(SECTION_PREFIX) else None


def _nodes(
    blocks: Sequence[MapBlockRow], catalog: TemplateCatalog
) -> tuple[dict[str, _Node], str | None]:
    slots = infer_slots(blocks, catalog)
    nodes = {
        block.block_id: _Node(
            level=block.level,
            kind=block.kind,
            parent=block.parent_id,
            section=_section_of(block.kind),
            slot=slots.get(block.block_id),
            content=block.content,
            editable=block.is_text_editable,
            deletable=block.is_deletable,
        )
        for block in blocks
    }
    activity = next((block.block_id for block in blocks if block.level == ACTIVITY_LEVEL), None)
    return nodes, activity


def _category(nodes: dict[str, _Node], key: str) -> _Node | None:
    node = nodes.get(key)
    while node is not None and node.level > CATEGORY_LEVEL:
        node = nodes.get(node.parent) if node.parent else None
    return node if node is not None and node.level == CATEGORY_LEVEL else None


def check_changes(
    items: Sequence[dict[str, JsonValue]],
    blocks: Sequence[MapBlockRow],
    catalog: TemplateCatalog,
    *,
    existing_draft: DraftState | None = None,
) -> tuple[PolicyIssue, ...]:
    """기존 블록 편집은 기록과 대조하고 새 경험 정리는 맵·카탈로그 규칙을 지킨다."""
    slots = catalog_slots(catalog)
    nodes, activity = _nodes(blocks, catalog)
    issues: list[PolicyIssue] = []
    updated: set[str] = set()
    moved: set[str] = set()

    def children(parent: str) -> list[_Node]:
        return [node for node in nodes.values() if node.parent == parent]

    for item in items:
        item_id = str(item.get("item_id"))

        def fail(code: str, item_id: str = item_id) -> None:
            issues.append(PolicyIssue(item_id, code))

        content = item.get("content")
        if isinstance(content, str) and len(content) > MAX_CONTENT_LENGTH:
            fail("content_too_long")
        action = item.get("action")
        if action == "update":
            target = str(item.get("target_id"))
            node = nodes.get(target)
            recorded = existing_draft is not None and is_recorded_edit(existing_draft, item)
            if node is None:
                fail("unknown_target")
            elif node.level == ACTIVITY_LEVEL:
                if not recorded or node.kind != "EXPERIENCE" or target != activity:
                    fail("activity_rename_not_allowed")
                elif (
                    not isinstance(content, str)
                    or not content.strip()
                    or len(content.encode("utf-16-le")) // 2 > 20
                    or not isinstance(item.get("explicit_request"), dict)
                ):
                    fail("invalid_activity_rename")
            elif node.level == CATEGORY_LEVEL:
                if not recorded or node.kind != "CONTENT":
                    fail("category_rename_not_allowed")
                elif not node.editable:
                    fail("not_editable")
                elif not isinstance(content, str) or not content.strip():
                    fail("content_required")
                elif len(content.encode("utf-16-le")) // 2 > MAX_CONTENT_LENGTH:
                    fail("content_too_long")
            elif not node.editable:
                fail("not_editable")
            elif not (isinstance(content, str) and content.strip()):
                fail("content_required")
            if target in updated:
                fail("duplicate_target")
            updated.add(target)
            continue
        if action == "move":
            target = str(item.get("target_id"))
            parent_key = item.get("parent_id") or item.get("parent_item_id")
            parent_key = str(parent_key) if parent_key is not None else ""
            node, parent = nodes.get(target), nodes.get(parent_key)
            if existing_draft is None or not is_recorded_edit(existing_draft, item):
                fail("unsupported_action")
                continue
            if node is None or parent is None:
                fail("unknown_target")
                continue
            subtree = {target}
            while True:
                descendants = {key for key, child in nodes.items() if child.parent in subtree}
                if descendants <= subtree:
                    break
                subtree.update(descendants)
            after = item.get("after_id")
            placement = item.get("placement")
            if (
                node.kind != "CONTENT"
                or node.level <= ACTIVITY_LEVEL
                or target in moved
                or parent_key in subtree
                or not isinstance(item.get("explicit_request"), dict)
                or any(nodes[key].kind.startswith(SECTION_PREFIX) for key in subtree)
                or not (
                    (parent.kind == "EXPERIENCE" and parent.level == ACTIVITY_LEVEL)
                    or (parent.kind == "CONTENT" or parent.kind.startswith(SECTION_PREFIX))
                    and parent.level < MAX_BLOCK_LEVEL
                )
            ):
                fail("move_not_allowed")
                continue
            if (placement == "after" or (placement is None and after is not None)) and (
                not isinstance(after, str)
                or after == target
                or after not in nodes
                or nodes[after].parent != parent_key
            ):
                fail("invalid_placement")
                continue
            if placement not in (None, "first", "last", "after") or (
                placement in ("first", "last") and after is not None
            ):
                fail("invalid_placement")
                continue
            delta = parent.level + 1 - node.level
            if max(nodes[key].level for key in subtree) + delta > MAX_BLOCK_LEVEL:
                fail("too_deep")
                continue
            node.parent = parent_key
            for key in subtree:
                nodes[key].level += delta
            moved.add(target)
            continue
        if action == "delete":
            target = str(item.get("target_id"))
            node = nodes.get(target)
            recorded = existing_draft is not None and is_recorded_edit(existing_draft, item)
            if not recorded:
                fail("unsupported_action")
                continue
            if node is None:
                fail("unknown_target")
                continue
            subtree = {target}
            while True:
                descendants = {key for key, child in nodes.items() if child.parent in subtree}
                if descendants <= subtree:
                    break
                subtree.update(descendants)
            if (
                node.level <= ACTIVITY_LEVEL
                or not isinstance(item.get("explicit_request"), dict)
                or any(nodes[key].kind != "CONTENT" or not nodes[key].deletable for key in subtree)
            ):
                fail("delete_not_allowed")
                continue
            if any(key not in {block.block_id for block in blocks} for key in subtree):
                fail("delete_created_block")
                continue
            for key in subtree:
                nodes.pop(key)
            continue
        if action != "add":
            fail("unsupported_action")
            continue
        parent_key = item.get("parent_id") or item.get("parent_item_id")
        parent = nodes.get(str(parent_key)) if parent_key is not None else None
        if parent is None:
            fail("unknown_parent")
            continue
        level = parent.level + 1
        section_kind = item.get("section_kind")
        slot_id = item.get("slot_id")
        node = _Node(level, "CONTENT", str(parent_key), None, None, None, True, True)
        if level > MAX_BLOCK_LEVEL:
            fail("too_deep")
        elif section_kind is not None:
            if level != CATEGORY_LEVEL or slot_id is not None or content is not None:
                fail("invalid_category")
            elif any(child.section == section_kind for child in children(str(parent_key))):
                fail("duplicate_category")
            node.kind, node.section = f"{SECTION_PREFIX}{section_kind}", str(section_kind)
        elif level == CATEGORY_LEVEL:
            recorded = existing_draft is not None and is_recorded_edit(existing_draft, item)
            after = item.get("after_id")
            placement = item.get("placement")
            if (
                not recorded
                or parent.kind != "EXPERIENCE"
                or str(parent_key) != activity
                or slot_id is not None
                or not isinstance(item.get("explicit_request"), dict)
                or not isinstance(content, str)
                or not content.strip()
                or len(content.encode("utf-16-le")) // 2 > MAX_CONTENT_LENGTH
            ):
                fail("category_required")
            elif (
                placement not in (None, "first", "last", "after")
                or (placement in ("first", "last") and after is not None)
                or (
                    (placement == "after" or (placement is None and after is not None))
                    and (
                        not isinstance(after, str)
                        or after not in nodes
                        or nodes[after].parent != str(parent_key)
                    )
                )
            ):
                fail("invalid_placement")
        elif slot_id is None:
            if parent.slot is not None and slots[parent.slot].is_anchor:
                fail("template_slot_required")
            if not (isinstance(content, str) and content.strip()):
                fail("content_required")
        else:
            slot = slots.get(str(slot_id))
            category = _category(nodes, str(parent_key))
            if slot is None:
                fail("unknown_slot")
            elif category is None or category.section != slot.section_id:
                fail("slot_section_mismatch")
            elif slot.level != level:
                fail("slot_level_mismatch")
            elif slot.template_id is not None:
                anchor = parent.slot is not None and slots[parent.slot].is_anchor
                if not anchor or slots[parent.slot].section_id != slot.section_id:  # type: ignore[index]
                    fail("anchor_required")
                siblings = [
                    slots[child.slot]
                    for child in children(str(parent_key))
                    if child.slot is not None
                ]
                if any(other.template_id != slot.template_id for other in siblings):
                    fail("mixed_templates")
                if any(other.slot_id == slot.slot_id for other in siblings):
                    fail("duplicate_slot")
            elif not slot.is_anchor and any(
                child.slot == slot.slot_id for child in children(str(parent_key))
            ):
                fail("duplicate_slot")
            if (
                slot is not None
                and not slot.is_anchor
                and not (isinstance(content, str) and content.strip())
            ):
                fail("content_required")
            node.slot = slot.slot_id if slot is not None else None
        node.content = content if isinstance(content, str) else None
        nodes[item_id] = node
    if activity is None:
        issues.append(PolicyIssue("", "activity_missing"))
    return tuple(issues)


def existing_contents(blocks: Sequence[MapBlockRow]) -> dict[str, str]:
    return {block.block_id: block.content for block in blocks if block.content}


def written_by_category(
    items: Sequence[Mapping[str, object]], item_ids: set[str], blocks: Sequence[MapBlockRow]
) -> dict[str, list[str]]:
    """이번에 넣거나 고친 문장을 카테고리 이름별로 모은다. 답변에서 위치를 지어내지 않게 하는 데 쓴다."""
    rows = {block.block_id: block for block in blocks}
    staged = {str(item["item_id"]): item for item in items}
    # 같은 요청에서 이름을 바꾼 카테고리는 저장된 이름이 아니라 바꾼 이름으로 안내한다.
    renamed = {
        str(item.get("target_id")): str(item["content"])
        for item in items
        if item.get("action") == "update" and item.get("content")
    }

    def category(item: Mapping[str, object]) -> str | None:
        seen: set[str] = set()
        while (key := str(item.get("parent_item_id"))) in staged and key not in seen:
            if item.get("section_kind"):
                break
            seen.add(key)
            item = staged[key]
        if section := item.get("section_kind"):
            return SECTION_LABELS.get(str(section))
        row = rows.get(str(item.get("target_id") or item.get("parent_id")))
        while row is not None and row.level > CATEGORY_LEVEL:
            row = rows.get(str(row.parent_id))
        if row is not None and row.level == CATEGORY_LEVEL:
            label = SECTION_LABELS.get(_section_of(row.kind) or "")
            return label or renamed.get(row.block_id, row.content)
        # 활동 바로 아래에 새로 만드는 사용자 카테고리.
        return str(item["content"]) if item.get("action") == "add" else None

    written: dict[str, list[str]] = {}
    for item in items:
        content = item.get("content")
        if str(item["item_id"]) in item_ids and isinstance(content, str) and content.strip():
            if name := category(item):
                written.setdefault(name, []).append(content)
    return written


class ActivityMapSource(Protocol):
    async def get_activity_snapshot(
        self, user_id: str, activity_id: str
    ) -> CurrentActivitySnapshot: ...


class CatalogSource(Protocol):
    async def get_catalog(self) -> TemplateCatalog: ...


@dataclass(frozen=True)
class MapView:
    """같은 활동·맵 버전에서 읽은 활동 블록과 카탈로그."""

    blocks: tuple[MapBlockRow, ...]
    catalog: TemplateCatalog


class MapPolicy:
    """현재 활동을 읽어 변경안 구조를 검사한다. 같은 버전의 조회 결과는 재사용한다."""

    def __init__(self, reader: ActivityMapSource, catalog: CatalogSource):
        self._reader = reader
        self._catalog = catalog
        self._last: tuple[tuple, MapView] | None = None

    async def view(self, activity: CurrentActivity) -> MapView:
        key = (
            activity.user_id,
            activity.activity_id,
            activity.activity_version,
            activity.map_version,
        )
        if self._last is not None and self._last[0] == key:
            return self._last[1]
        snapshot = await self._reader.get_activity_snapshot(activity.user_id, activity.activity_id)
        current = snapshot.activity
        if (current.activity_version, current.map_version) != (
            activity.activity_version,
            activity.map_version,
        ):
            raise ToolDispatchError(
                "version_conflict", "활동 내용이 바뀌었습니다. 다시 조회한 뒤 정리해 주세요."
            )
        view = MapView(blocks=snapshot.blocks, catalog=await self._catalog.get_catalog())
        self._last = (key, view)
        return view

    async def written(
        self,
        items: Sequence[Mapping[str, object]],
        item_ids: set[str],
        context: ToolExecutionContext,
    ) -> dict[str, list[str]]:
        return written_by_category(items, item_ids, (await self.view(context.activity)).blocks)

    async def existing_contents(self, context: ToolExecutionContext) -> dict[str, str]:
        return existing_contents((await self.view(context.activity)).blocks)

    async def __call__(
        self, plan: ExperiencePlan, context: ToolExecutionContext
    ) -> tuple[PolicyIssue, ...]:
        view = await self.view(context.activity)
        try:
            items = staged_items(context.draft.items, plan_additions(plan))
        except ReconcileError:
            return (PolicyIssue("", "duplicate_target"),)
        return check_changes(items, view.blocks, view.catalog, existing_draft=context.draft)
