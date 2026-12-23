"""프로그램 설명: 현재 활동을 새로 읽고 요청한 편집 동작으로 연결

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 대상·도착 위치 ID가 틀리면 바로잡을 방법 안내, 말한 카테고리와 다른 곳으로 옮기는 것 차단, 삭제한 문장 되살리기 연결, 말한 문장과 비슷한 다른 문장을 지우는 것 차단, 사용자가 시킨 변경인지 LLM으로 확인 [FO-256] |
| 2026.12.23 | 최진혁 | 되살릴 문장이 말한 문장인지 확인하도록 삭제 기록 전달 [FO-256] |
"""

import re
from collections.abc import Awaitable, Callable, Sequence
from typing import Protocol

from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.integrations.map.map_lookup import FIXED_LABELS
from features.experience_agent.tools.block_edit.request_check import check_requested
from features.experience_agent.tools.block_edit.stage_category import stage_category_create
from features.experience_agent.tools.block_edit.stage_delete import stage_block_delete
from features.experience_agent.tools.block_edit.stage_move import stage_block_move
from features.experience_agent.tools.block_edit.stage_restore import stage_block_restore
from features.experience_agent.tools.block_edit.stage_revise import stage_draft_revise
from features.experience_agent.tools.block_edit.stage_update import (
    stage_activity_rename,
    stage_block_update,
)
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.intent import IntentModel
from features.experience_agent.tools.map_change_lookup.changes import DeletedText
from features.experience_agent.tools.spoken_change import compact


class ActivityReader(Protocol):
    """소유 활동과 버전을 같은 시점에 읽는다."""

    async def get_activity_snapshot(
        self, user_id: str, activity_id: str
    ) -> CurrentActivitySnapshot: ...


DeletedReader = Callable[[str, str], Awaitable[Sequence[DeletedText]]]


def _next_step(error: ToolDispatchError, snapshot: CurrentActivitySnapshot) -> str:
    """대상이나 도착 위치의 ID가 틀렸을 때 사용자에게 되묻지 않고 바로잡을 방법을 붙인다."""
    if error.code in ("unknown_block", "activity_delete_forbidden", "activity_update_forbidden"):
        return (
            " block_id를 추측하지 마세요. 사용자에게 위치를 묻지 말고, 최근 대화에서 말한 문장의 낱말로 "
            "experience_lookup search를 해서 나온 block_id로 다시 호출하세요."
        )
    if error.code in ("invalid_destination", "move_into_self"):
        categories = ", ".join(
            f"{block.content or FIXED_LABELS.get(block.kind, '이름 없음')}={block.block_id}"
            for block in snapshot.blocks
            if block.level == 3
        )
        return f" 카테고리로 옮기려면 parent_id에 카테고리 ID를 넣어 다시 호출하세요: {categories}"
    return ""


def _check_named_destination(args: BlockEditInput, snapshot: CurrentActivitySnapshot) -> None:
    """사용자가 말한 카테고리와 다른 곳으로 옮기고 옮겼다고 답하는 것을 막는다."""
    if args.action != "move" or args.explicit_request is None:
        return
    blocks = {block.block_id: block for block in snapshot.blocks}
    quote = "".join(args.explicit_request.quote.split())
    named = {}
    for block in snapshot.blocks:
        label = "".join((block.content or FIXED_LABELS.get(block.kind) or "").split())
        if (
            block.level == 3
            and label
            and re.search(
                re.escape(label) + r"['\"’”]?(?:카테고리|항목)?(?:으로|로|쪽|아래|밑|안)", quote
            )
        ):
            named[block.block_id] = block.content or FIXED_LABELS.get(block.kind)
    node = blocks.get(args.parent_id or "")
    while node is not None and node.level > 3:
        node = blocks.get(node.parent_id or "")
    # 두 곳 이상을 말했으면 어느 쪽이 도착지인지 단정하지 않는다.
    if len(set(named.values())) == 1 and node is not None and node.block_id not in named:
        category_id, name = next(iter(named.items()))
        raise ToolDispatchError(
            "wrong_destination",
            f"사용자가 말한 도착 카테고리는 '{name}'인데 parent_id {args.parent_id}는 다른 곳입니다. "
            f"parent_id={category_id}로 다시 호출하세요. 사용자에게 묻지 않습니다.",
        )


def _check_named_sentence(
    args: BlockEditInput, snapshot: CurrentActivitySnapshot, message: str | None
) -> None:
    """사용자가 문장 전체를 말했는데 그 일부와 같은 다른 문장을 지우거나 옮기는 것을 막는다."""
    if args.action not in ("delete", "move"):
        return
    said = compact(message or "")
    texts = {block.block_id: compact(block.content) for block in snapshot.blocks if block.content}
    target = texts.get(args.target_id or "")
    spoken = [(len(text), block_id) for block_id, text in texts.items() if text and text in said]
    if not target or not spoken:
        return
    named_id = max(spoken)[1]
    named = texts[named_id]
    # 더 긴 문장을 빼고도 대상이 따로 언급됐으면 사용자가 대상을 직접 말한 것이다.
    if target != named and target in named and target not in said.replace(named, " "):
        raise ToolDispatchError(
            "wrong_target",
            f"사용자가 말한 문장은 이 블록이 아니라 {named_id}입니다. target_id={named_id}로 다시 호출하세요.",
        )


def build_block_edit(
    reader: ActivityReader,
    deleted_reader: DeletedReader | None = None,
    *,
    intent: IntentModel,
):
    """서버가 확인한 현재 활동에 대해서만 구현된 편집 함수를 실행한다."""

    async def handle(args: BlockEditInput, context: ToolExecutionContext) -> ToolResult:
        try:
            snapshot = await reader.get_activity_snapshot(
                context.request.user_id, context.request.activity_id
            )
        except SessionNotFoundError:
            raise ToolDispatchError(
                "activity_not_found", "현재 활동을 다시 확인해 주세요."
            ) from None
        handlers = {
            "rename_activity": stage_activity_rename,
            "update": stage_block_update,
            "delete": stage_block_delete,
            "move": stage_block_move,
            "create_category": stage_category_create,
            "revise_draft": stage_draft_revise,
        }
        deleted: Sequence[DeletedText] = ()
        try:
            if args.action == "restore":
                if deleted_reader is None:
                    raise ToolDispatchError(
                        "restore_unavailable", "삭제 기록을 조회할 수 없어 되살릴 수 없습니다."
                    )
                deleted = await deleted_reader(context.request.user_id, context.request.activity_id)
                result = stage_block_restore(args, context, snapshot, deleted)
            else:
                _check_named_destination(args, snapshot)
                _check_named_sentence(args, snapshot, context.request.user_message)
                result = handlers[args.action](args, context, snapshot)
            await check_requested(intent, args, context, snapshot, result, deleted)
            return result
        except ToolDispatchError as error:
            raise ToolDispatchError(
                error.code, error.message + _next_step(error, snapshot)
            ) from None

    return handle
