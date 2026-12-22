"""프로그램 설명: 삭제한 문장을 저장 기록의 원문 그대로 다시 넣는 변경안 작성

문장은 메인 에이전트가 보낸 말이 아니라 서버의 저장 기록에서 가져온다. 하위 내용은 함께 되살리지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
"""

from collections.abc import Sequence

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import CommitAddItem
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.integrations.map.map_lookup import FIXED_LABELS
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import record_edit_call, validate_edit
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.map_change_lookup.changes import (
    SEPARATOR,
    DeletedText,
    clip,
)


def _place(path: str, snapshot: CurrentActivitySnapshot, activity_id: str) -> tuple[str, str]:
    """삭제 당시 경로를 지금 맵에서 따라가 (넣을 부모 ID, 원래 문장)을 찾는다."""
    parent_id, rest = activity_id, path.partition(SEPARATOR)[2]
    while True:
        matched = [
            (block.block_id, label)
            for block in snapshot.blocks
            if block.parent_id == parent_id
            and (label := block.content or FIXED_LABELS.get(block.kind) or block.placeholder)
            and rest.startswith(label + SEPARATOR)
        ]
        if not matched:
            break
        parent_id, label = max(matched, key=lambda item: len(item[1]))
        rest = rest[len(label + SEPARATOR) :]
    if not rest or SEPARATOR in rest:
        raise ToolDispatchError(
            "restore_place_missing",
            "삭제한 문장이 있던 자리가 지금 맵에 없어 원래대로 넣을 수 없습니다. 어느 카테고리에 넣을지 "
            "사용자에게 확인하세요.",
        )
    return parent_id, rest


def stage_block_restore(
    arguments: BlockEditInput,
    context: ToolExecutionContext,
    snapshot: CurrentActivitySnapshot,
    deleted: Sequence[DeletedText],
) -> ToolResult:
    """현재 활동에서 삭제한 문장 하나를 원래 자리에 추가하는 작업을 준비한다."""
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
    target = next((item for item in deleted if item.block_id == arguments.target_id), None)
    if target is None:
        listed = "; ".join(
            f"{item.block_id}='{clip(item.path.split(SEPARATOR)[-1])}'" for item in deleted[:10]
        )
        raise ToolDispatchError(
            "deleted_block_not_found",
            f"삭제 기록에 없는 ID입니다. 삭제한 문장: {listed or '없음'}. 목록이 있으면 사용자가 말한 "
            "문장의 ID로 바로 다시 호출하세요. 사용자는 ID를 모르니 ID나 원문을 묻지 마세요.",
        )
    if target.has_children and target.is_latest_save:
        raise ToolDispatchError(
            "use_revert_button",
            "하위 내용까지 함께 삭제한 가장 최근 저장입니다. 되돌리기 버튼을 누르면 하위 내용까지 모두 "
            "돌아온다고 안내하세요.",
        )
    parent_id, content = _place(target.path, snapshot, context.request.activity_id)
    if any(block.parent_id == parent_id and block.content == content for block in snapshot.blocks):
        raise ToolDispatchError(
            "already_restored", "같은 자리에 같은 문장이 이미 있습니다. 이미 있다고 답하세요."
        )
    change = CommitAddItem(
        item_id=checked.item_id,
        parent_id=parent_id,
        content=content,
        explicit_request=arguments.explicit_request,
    ).model_dump(mode="json", exclude_none=True)
    draft = DraftState.model_validate(
        {
            **context.draft.model_dump(mode="json"),
            "version": context.draft.version + 1,
            "items": [*context.draft.items, change],
        }
    )
    parent = checked.blocks[parent_id]
    return ToolResult(
        data={
            "status": "staged",
            "item_id": checked.item_id,
            "content": content,
            "parent": parent.content or FIXED_LABELS.get(parent.kind) or parent.placeholder,
            "note": "삭제했던 문장을 원래 자리에 그대로 다시 넣었습니다. 넣은 문장과 위치만 짧게 알려주세요."
            + (
                " 함께 삭제된 하위 내용은 되살리지 못했다는 것도 알려주세요."
                if target.has_children
                else ""
            ),
        },
        draft=record_edit_call(draft, checked),
    )
