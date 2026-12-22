"""프로그램 설명: 현재 활동을 새로 읽고 요청한 편집 동작으로 연결

작성자: 최진혁
최초 작성일: 2026.12.22
"""

from typing import Protocol

from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools.block_edit.stage_category import stage_category_create
from features.experience_agent.tools.block_edit.stage_delete import stage_block_delete
from features.experience_agent.tools.block_edit.stage_move import stage_block_move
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


class ActivityReader(Protocol):
    """소유 활동과 버전을 같은 시점에 읽는다."""

    async def get_activity_snapshot(
        self, user_id: str, activity_id: str
    ) -> CurrentActivitySnapshot: ...


def build_block_edit(reader: ActivityReader):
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
        return handlers[args.action](args, context, snapshot)

    return handle
