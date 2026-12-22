"""프로그램 설명: 블록 편집의 공통 범위·버전·요청 근거와 중복 호출 검사

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 현재 활동·요청 근거·버전·호출 지문과 모호한 이동 요청 검사 [FO-254] |
| 2026.12.22 | 최진혁 | 변경안 버전 충돌·활동명 대상 오류 안내, 활동명 변경 근거에 '활동' 또는 현재 활동 이름 요구 [FO-254] |
| 2026.12.22 | 최진혁 | '지우지 마' 부정 차단, 따옴표 속 대상 이름은 모호성 검사에서 제외 [FO-254] |
| 2026.12.22 | 최진혁 | 변경안 보정으로 고친 작업도 블록 편집 기록으로 인정 [FO-254] |

사용자 요청의 실제 의도와 모호성은 메인 에이전트가 확인한다. 여기서는 별도 LLM 호출 없이
명확하지 않은 표현을 보수적으로 차단한다. 표현 규칙만으로 모든 의도를 증명하지는 못한다.
"""

import hashlib
import json
import re
from bisect import bisect_right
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

_REQUEST_VERBS = {
    "rename_activity": re.compile(r"(?:바꿔|바꾸|변경해|변경하|수정해|수정하|고쳐|고치)"),
    "delete": re.compile(r"(?:삭제해|삭제하|지워|지우|없애|제거해|제거하)"),
    "move": re.compile(r"(?:옮겨|옮기|이동해|이동하|배치해|배치하)"),
    "create_category": re.compile(r"(?:만들어|만들|생성해|생성하|추가해|추가하)"),
}
_AMBIGUOUS = re.compile(
    r"(?:하지\s*마|지\s*마|지\s*말|지\s*않|안\s*(?:바꾸|고치|삭제|지우|옮기|이동|만들|생성|추가)|"
    r"(?:될까|할까|하면|한다면|하는지|가능한지|방법|예시|취소|해도\s*(?:돼|되|될|괜찮)))"
)
_QUOTED = re.compile(r'"[^"\r\n]*"|\'[^\'\r\n]*\'|“[^”\r\n]*”|‘[^’\r\n]*’')
_REPORTED_SPEECH = re.compile(r"(?:줘|주세요|달라)?(?:라고|라는|라며)")
_AMBIGUOUS_MOVE = re.compile(
    r"(?:첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+)\s*번째\s*블록(?:으로|로)\s*(?:옮|이동)"
)


def _explicit_verb(verb: re.Pattern, message: str, quote: str) -> bool:
    """원문 전체에서 인용이 아닌 동사가 제출한 근거 안에 있는지 확인한다."""
    text = _QUOTED.sub(lambda match: " " * len(match.group()), message)
    quote_starts = []
    start = 0
    while (start := message.find(quote, start)) >= 0:
        quote_starts.append(start)
        start += 1
    for match in verb.finditer(text):
        index = bisect_right(quote_starts, match.start()) - 1
        if (
            index >= 0
            and match.end() <= quote_starts[index] + len(quote)
            and not _REPORTED_SPEECH.match(message[match.end() :])
        ):
            return True
    return False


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
    verb = _REQUEST_VERBS.get(arguments.action)
    if verb is not None and (
        proof is None
        or not _explicit_verb(verb, request.user_message or "", proof.quote)
        # 따옴표로 감싼 대상 이름("취소 사유" 등)은 지시가 아니므로 빼고 모호성을 본다.
        or _AMBIGUOUS.search(_QUOTED.sub(" ", request.user_message or ""))
    ):
        raise ToolDispatchError(
            "request_intent_unclear", "요청한 편집이 명확하지 않습니다. 사용자에게 확인해 주세요."
        )
    # 블록 이름을 바꾸려는 요청이 활동 이름 변경으로 잘못 들어오는 것을 막는다.
    if (
        arguments.action == "rename_activity"
        and proof is not None
        and "활동" not in proof.quote
        and current.name not in proof.quote
    ):
        raise ToolDispatchError(
            "request_intent_unclear",
            "활동 이름 변경 근거에는 '활동' 또는 현재 활동 이름이 있어야 합니다. "
            "블록 내용 수정이면 action=update를 쓰세요.",
        )
    if arguments.action == "move" and _AMBIGUOUS_MOVE.search(request.user_message or ""):
        raise ToolDispatchError(
            "request_intent_unclear", "이동할 순서인지 하위 위치인지 사용자에게 확인해 주세요."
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
        if block_id is not None and block_id not in blocks:
            raise ToolDispatchError("unknown_block", "현재 활동에 없는 블록입니다.")

    if not isinstance(context.tool_call_id, str) or not context.tool_call_id.strip():
        raise ToolDispatchError("invalid_call_id", "도구 호출을 확인하지 못했습니다.")
    item_id = "be_" + uuid5(NAMESPACE_URL, f"{request.request_id}:{context.tool_call_id}").hex
    payload = arguments.model_dump(mode="json")
    # 새 선택 필드가 없는 기존 호출의 지문은 배포 전후에도 유지한다.
    if payload.get("section_kind") is None:
        payload.pop("section_kind", None)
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
