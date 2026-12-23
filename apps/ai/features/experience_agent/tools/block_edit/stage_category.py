"""프로그램 설명: 새 카테고리를 만드는 변경안 작성

사용자가 분명히 요청했을 때만 현재 활동 아래에 만든다. 실제 맵에는 저장하지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 사용자가 말한 이름 대신 설명문을 카테고리 이름으로 쓰지 못하게 하고, 함께 말한 내용도 정리하도록 안내 추가 [FO-256] |
| 2026.12.23 | 최진혁 | 최근 대화에서 정한 카테고리 이름 허용 [FO-256] |
"""

from difflib import SequenceMatcher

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


def _rewrites_user_name(name: str, message: str, talked: str = "") -> bool:
    """사용자의 말을 일부 가져왔지만 그대로 쓰지 않은 이름인지 본다. 최근 대화에서 정한 이름은 괜찮다."""
    name, message, talked = ("".join(text.split()).casefold() for text in (name, message, talked))
    if name in message or name in talked:
        return False
    # 겹치는 말이 없으면 "응"처럼 앞선 대화에서 정한 이름일 수 있어 막지 않는다.
    return SequenceMatcher(None, name, message, autojunk=False).find_longest_match().size > 1


def _content_note(item_id: str, context: ToolExecutionContext) -> str:
    """같은 요청에서 말한 내용을 빠뜨리고 빈 카테고리만 만들지 않도록 다음 호출을 알려 준다."""
    return (
        " 사용자가 이번 발언에서 여기에 넣을 내용도 말했다면 아직 끝나지 않았습니다. 맵이나 지난 대화를 "
        "찾지 말고 바로 experience_organize를 호출하세요: "
        f'source_refs=["message:{context.request.message_id}"], target_category_item_id="{item_id}". '
        "파일 내용을 넣어 달라고 했으면 source_refs에 그 file_id를 넣으세요."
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
    talked = "\n".join(
        text
        for turn in context.recent_turns
        for text in (turn.message.user_message or "", *turn.message.ai_responses)
    )
    if arguments.content and _rewrites_user_name(
        arguments.content, context.request.user_message or "", talked
    ):
        raise ToolDispatchError(
            "category_name_mismatch",
            "content에는 설명 없이 사용자가 말한 카테고리 이름만 글자 그대로 넣어 다시 호출하세요. "
            '예: "\'수상\' 카테고리 만들어줘" → content: "수상"',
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
            "note": "카테고리 생성 변경안입니다. 답변 뒤 서버가 자동 저장하니 반영 여부를 묻지 마세요."
            + ("" if arguments.section_kind else _content_note(checked.item_id, context)),
        },
        draft=draft,
    )
