"""프로그램 설명: 현재 활동의 카테고리 생성 변경안 작성

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 사용자·기본 카테고리 생성과 임시 참조 검사 [FO-254] |
"""

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import SECTION_LABELS, CommitAddItem
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools.block_edit.stage_move import _Tree
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import record_edit_call, validate_edit
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)


def stage_category_create(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """명시적 요청을 확인하고 현재 활동 아래 생성 작업을 준비한다."""
    if arguments.action != "create_category":
        raise ToolDispatchError("invalid_action", "카테고리 생성 요청이 아닙니다.")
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
    parent_id = arguments.parent_id
    if parent_id is None:
        raise ToolDispatchError("invalid_tool_input", "현재 활동을 확인해 주세요.")
    root = checked.blocks[parent_id]
    if root.kind != "EXPERIENCE" or root.level != 2:
        raise ToolDispatchError("invalid_activity", "현재 활동을 확인하지 못했습니다.")

    tree = _Tree(dict(checked.blocks))
    for item in context.draft.items:
        tree.apply(item)
    parent = tree.nodes.get(parent_id)
    if parent is None:
        raise ToolDispatchError("invalid_activity", "현재 활동을 확인하지 못했습니다.")
    if arguments.section_kind is not None and any(
        tree.nodes[key].kind == f"SECTION_{arguments.section_kind}" for key in parent.children
    ):
        raise ToolDispatchError("duplicate_category", "같은 기본 카테고리가 이미 있습니다.")

    siblings = list(parent.children)
    temporary_key = f"temporary:{checked.item_id}"
    tree.insert(siblings, temporary_key, arguments.placement, arguments.after_id)
    change = CommitAddItem(
        item_id=checked.item_id,
        parent_id=parent_id,
        section_kind=arguments.section_kind,
        content=arguments.content,
        placement=arguments.placement,
        after_id=arguments.after_id,
        explicit_request=arguments.explicit_request,
    ).model_dump(mode="json", exclude_none=True)
    draft = DraftState.model_validate(
        {
            **context.draft.model_dump(mode="json"),
            "version": context.draft.version + 1,
            "items": [*context.draft.items, change],
        }
    )
    draft = record_edit_call(draft, checked)
    return ToolResult(
        data={
            "status": "staged",
            "item_id": checked.item_id,
            "parent_id": parent_id,
            "name": SECTION_LABELS[arguments.section_kind]
            if arguments.section_kind
            else arguments.content,
            "kind": f"SECTION_{arguments.section_kind}" if arguments.section_kind else "CONTENT",
            "level": 3,
            "position": siblings.index(temporary_key) + 1,
            "temporary_reference": {"parent_item_id": checked.item_id},
            "note": "카테고리 생성 변경안입니다. 답변 뒤 서버가 자동 저장하니 반영 여부를 묻지 마세요.",
        },
        draft=draft,
    )
