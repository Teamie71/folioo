"""프로그램 설명: 블록 편집의 공통 검사(범위·버전·사용자 요청 근거·중복 호출)

소유 범위·버전·대상처럼 코드로 확인할 수 있는 사실만 본다. 사용자가 시킨 일인지는 request_check가 확인한다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | old_text가 없는 호출은 이전과 같은 호출로 알아보게 처리, 요청 낱말 검사를 LLM 확인(request_check)으로 옮김 [FO-256] |
"""

import hashlib
import json
import re
from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType
from uuid import NAMESPACE_URL, uuid5

from features.experience_agent.agent.state import DraftState, EditCallReceipt
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    MapBlockRow,
)
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext

QUOTED = re.compile(r'"[^"\r\n]*"|\'[^\'\r\n]*\'|“[^”\r\n]*”|‘[^’\r\n]*’')


@dataclass(frozen=True)
class ValidatedEdit:
    """검사된 활동 블록과 동일 호출을 위한 내부 식별 정보."""

    blocks: Mapping[str, MapBlockRow]
    item_id: str
    fingerprint: str
    replayed: bool = False
    item_still_present: bool = False
    item_unchanged: bool | None = None


def _fingerprint(value: object) -> str:
    return hashlib.sha256(
        json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()


def is_recorded_edit(draft: DraftState, item: dict) -> bool:
    """변경안 항목이 블록 편집에서 기록한 원래 항목과 같은지 확인한다."""
    item_id = item.get("item_id")
    if not isinstance(item_id, str):
        return False
    original = next(
        (candidate for candidate in draft.items if candidate.get("item_id") == item_id), None
    )
    receipt = next((entry for entry in draft.edit_call_receipts if entry.item_id == item_id), None)
    if original != item or receipt is None or receipt.item_fingerprint is None:
        return False
    # 가장 최근 변경안 보정이 이 작업을 고쳤으면 그 결과와, 아니면 처음 기록과 비교한다.
    revised = next(
        (
            entry.revised_items[item_id]
            for entry in reversed(draft.edit_call_receipts)
            if item_id in entry.revised_items
        ),
        receipt.item_fingerprint,
    )
    return revised == _fingerprint(item)


def record_edit_call(
    draft: DraftState, edit: ValidatedEdit, revised_items: Mapping[str, str] | None = None
) -> DraftState:
    """항목과 별도로 호출 완료 기록을 변경안에 보관한다."""
    if edit.replayed or any(
        receipt.item_id == edit.item_id for receipt in draft.edit_call_receipts
    ):
        raise ToolDispatchError("duplicate_call_conflict", "이미 처리한 호출입니다.")
    item = next((item for item in draft.items if item.get("item_id") == edit.item_id), None)
    return DraftState.model_validate(
        {
            **draft.model_dump(mode="json"),
            "edit_call_receipts": [
                *[receipt.model_dump(mode="json") for receipt in draft.edit_call_receipts],
                EditCallReceipt(
                    item_id=edit.item_id,
                    fingerprint=edit.fingerprint,
                    item_fingerprint=_fingerprint(item) if item is not None else None,
                    revised_items=dict(revised_items or {}),
                ).model_dump(mode="json"),
            ],
        }
    )


def validate_edit(
    arguments: BlockEditInput,
    context: ToolExecutionContext,
    snapshot: CurrentActivitySnapshot,
) -> ValidatedEdit:
    """서버가 읽은 활동·두 버전, 원문, 대상 및 같은 호출의 기존 변경을 확인한다."""
    request, activity, current = context.request, context.activity, snapshot.activity
    if (request.user_id, request.activity_id) != (activity.user_id, activity.activity_id) or (
        current.user_id,
        current.activity_id,
    ) != (request.user_id, request.activity_id):
        raise ToolDispatchError("activity_scope_mismatch", "현재 활동의 내용만 편집할 수 있습니다.")
    if (current.activity_version, current.map_version) != (
        activity.activity_version,
        activity.map_version,
    ):
        raise ToolDispatchError("version_conflict", "활동이 변경되었습니다. 다시 조회해 주세요.")
    proof = arguments.explicit_request
    if proof is not None and (
        int(proof.message_id) != request.message_id
        or proof.quote not in (request.user_message or "")
    ):
        raise ToolDispatchError(
            "invalid_request_evidence", "현재 사용자 원문과 일치하는 근거가 필요합니다."
        )
    blocks = {block.block_id: block for block in snapshot.blocks}
    root = blocks.get(request.activity_id)
    if len(blocks) != len(snapshot.blocks) or root is None or root.level != 2:
        raise ToolDispatchError(
            "invalid_activity_snapshot", "현재 활동 구조를 확인하지 못했습니다."
        )
    for block in blocks.values():
        if block.block_id == root.block_id:
            continue
        parent = blocks.get(block.parent_id or "")
        if parent is None or block.level != parent.level + 1 or not 3 <= block.level <= 5:
            raise ToolDispatchError(
                "invalid_activity_snapshot", "현재 활동 구조를 확인하지 못했습니다."
            )

    if arguments.action == "rename_activity" and arguments.target_id != request.activity_id:
        raise ToolDispatchError(
            "activity_scope_mismatch",
            "rename_activity는 현재 활동 이름만 바꿉니다. 블록 내용은 action=update로 수정하세요.",
        )
    if arguments.action == "create_category" and arguments.parent_id != request.activity_id:
        raise ToolDispatchError(
            "activity_scope_mismatch", "카테고리는 현재 활동 아래에 생성합니다."
        )
    for block_id in (arguments.target_id, arguments.parent_id, arguments.after_id):
        # restore의 대상은 이미 삭제돼 맵에 없고, 저장 기록에서 따로 확인한다.
        if arguments.action == "restore" and block_id == arguments.target_id:
            continue
        if block_id is not None and block_id not in blocks:
            raise ToolDispatchError("unknown_block", "현재 활동에 없는 블록입니다.")

    if not isinstance(context.tool_call_id, str) or not context.tool_call_id.strip():
        raise ToolDispatchError("invalid_call_id", "도구 호출을 확인하지 못했습니다.")
    item_id = "be_" + uuid5(NAMESPACE_URL, f"{request.request_id}:{context.tool_call_id}").hex
    payload = arguments.model_dump(mode="json")
    # 새 선택 필드가 없는 기존 호출의 지문은 배포 전후에도 유지한다.
    if payload.get("section_kind") is None:
        payload.pop("section_kind", None)
    if payload.get("old_text") is None:
        payload.pop("old_text", None)
    fingerprint = _fingerprint(payload)
    receipt = next(
        (item for item in context.draft.edit_call_receipts if item.item_id == item_id), None
    )
    if receipt is not None and receipt.fingerprint != fingerprint:
        raise ToolDispatchError("duplicate_call_conflict", "이미 처리한 호출의 입력이 다릅니다.")
    existing = next((item for item in context.draft.items if item.get("item_id") == item_id), None)
    if receipt is None and existing is not None:
        raise ToolDispatchError("duplicate_call_conflict", "변경안에 같은 작업 ID가 있습니다.")
    if (
        receipt is None
        and arguments.expected_draft_version is not None
        and (arguments.expected_draft_version != context.draft.version)
    ):
        raise ToolDispatchError(
            "draft_version_conflict",
            f"현재 변경안 버전은 {context.draft.version}입니다. 맵·활동 버전이 아니라 "
            "직전 도구 결과의 draft.version을 쓰거나, 보정이 아니면 생략하세요.",
        )
    return ValidatedEdit(
        blocks=MappingProxyType(blocks),
        item_id=item_id,
        fingerprint=fingerprint,
        replayed=receipt is not None,
        item_still_present=existing is not None,
        item_unchanged=(
            existing is not None and _fingerprint(existing) == receipt.item_fingerprint
            if receipt is not None and receipt.item_fingerprint is not None
            else None
        ),
    )
