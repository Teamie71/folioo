"""프로그램 설명: 활동 이름과 블록 내용을 바꾸는 변경안 작성

새 문장은 메인 에이전트가 완성해 넘긴다. 여기서는 모델을 부르거나 실제로 저장하지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 문장 일부만 바꾸고 나머지는 그대로 두며, 바뀐 내용이 없을 때 다시 바꾸도록 안내, 말한 새 표현이 빠지면 말한 그대로 수정 [FO-256] |
| 2026.12.23 | 최진혁 | 제외·생략해 달라는 말을 되살리지 않도록 수정 [FO-256] |
"""

import re
from difflib import SequenceMatcher

from pydantic import JsonValue

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.contracts import CommitUpdateItem
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.block_edit.validation import (
    QUOTED,
    record_edit_call,
    validate_edit,
)
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.spoken_change import misses_change, spoken_change

_REMOVAL_REQUEST = re.compile(r"(?:빼|삭제|지우|지워|없애|줄여|줄이|제외|생략|전체|통째)")


def stage_activity_rename(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """현재 활동 이름을 검증한 뒤 저장 전 변경안에 넣는다."""
    if arguments.action != "rename_activity":
        raise ToolDispatchError("invalid_action", "활동 이름 변경 요청이 아닙니다.")
    return _stage_update(arguments, context, snapshot)


def stage_block_update(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
    """현재 활동의 수정 가능한 내용 블록을 저장 전 변경안에 넣는다."""
    if arguments.action != "update":
        raise ToolDispatchError("invalid_action", "블록 내용 수정 요청이 아닙니다.")
    return _stage_update(arguments, context, snapshot)


def _replace_part(before: str, old_text: str, new_text: str) -> str:
    """바꿀 부분만 새 말로 바꾸고 나머지 문장은 그대로 둔다."""
    count = before.count(old_text)
    if count != 1:
        raise ToolDispatchError(
            "old_text_mismatch",
            f"old_text가 지금 문장에 {count}번 나옵니다. 한 번만 나오도록 아래 문장에서 글자 그대로 "
            f"골라 다시 호출하세요. 지금 문장: {before}",
        )
    head, tail = before.split(old_text)
    if any(len(rest.strip()) > 10 and rest.strip() in new_text for rest in (head, tail)):
        raise ToolDispatchError(
            "content_repeats_sentence",
            "content에 바꾸지 않을 문장까지 들어 있습니다. old_text 자리에 들어갈 말만 넣어 다시 호출하세요.",
        )
    return head + new_text + tail


def _quoted_phrases(message: str) -> list[str]:
    """사용자가 따옴표로 정해 준 표현."""
    return [text[1:-1].strip() for text in QUOTED.findall(message)]


def _keep_unasked(old: str, new: str, message: str) -> tuple[str, str]:
    """바꿀 표현을 정해 준 요청에서 사용자가 말하지 않은 채 사라진 말을 되살린다. (새 문장, 되살린 말)"""
    asked = _quoted_phrases(message)
    if _REMOVAL_REQUEST.search(QUOTED.sub(" ", message)):
        return new, ""
    # 줄바꿈까지 그대로 되살리도록 낱말 뒤 공백을 함께 나눈다.
    before, after = (re.findall(r"\S+\s*", text) for text in (old, new))
    words = [[token.strip() for token in tokens] for tokens in (before, after)]
    kept: list[str] = []
    restored: list[str] = []
    for tag, i, j, k, m in SequenceMatcher(None, *words, autojunk=False).get_opcodes():
        # 다른 말로 바뀐 부분은 요청한 수정으로 보고, 대신할 말 없이 사라진 부분만 되살린다.
        lost = [token for token in before[i:j] if tag == "delete" and token[:2] not in message]
        restored += lost
        kept += lost + after[k:m]
    if not kept:
        return new, ""
    text = "".join(token if token[-1].isspace() else token + " " for token in kept).rstrip()
    # 되살린 말이 요청한 표현 중간에 끼면 요청대로 바뀌지 않으므로 그대로 둔다.
    if not restored or not any(part and part in text for part in asked):
        return new, ""
    return text, "".join(restored).strip()


def _stage_update(
    arguments: BlockEditInput, context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> ToolResult:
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

    target_id, content = arguments.target_id, arguments.content
    if target_id is None or content is None:
        raise ToolDispatchError("invalid_tool_input", "대상과 새 내용이 필요합니다.")
    target = checked.blocks[target_id]
    if arguments.action == "rename_activity":
        if target.kind != "EXPERIENCE" or target.level != 2:
            raise ToolDispatchError("invalid_activity", "현재 활동 이름을 확인하지 못했습니다.")
    elif target_id == context.request.activity_id or target.level == 2:
        raise ToolDispatchError(
            "activity_update_forbidden", "활동 이름 변경을 별도로 요청해 주세요."
        )
    elif target.kind.startswith("SECTION_"):
        raise ToolDispatchError("protected_category", "기본 카테고리 이름은 수정할 수 없습니다.")
    elif target.kind != "CONTENT" or not target.is_text_editable:
        raise ToolDispatchError("not_editable", "수정할 수 없는 블록입니다.")

    # 삭제 예정인 블록 또는 그 하위를 수정하지 않는다.
    ancestors = {target_id}
    node = target
    while node.block_id != context.request.activity_id:
        node = checked.blocks[node.parent_id]
        ancestors.add(node.block_id)
    if any(
        item.get("action") == "delete" and item.get("target_id") in ancestors
        for item in context.draft.items
    ):
        raise ToolDispatchError("target_pending_delete", "삭제 예정인 블록은 수정할 수 없습니다.")

    items = list(context.draft.items)
    previous = [
        item
        for item in items
        if item.get("action") == "update" and item.get("target_id") == target_id
    ]
    if len(previous) > 1:
        raise ToolDispatchError("invalid_draft", "같은 블록의 기존 수정이 여러 개입니다.")
    old_item = previous[0] if previous else None
    before = old_item.get("content") if old_item else target.content
    restored = corrected = ""
    if arguments.action == "update":
        message = context.request.user_message or ""
        old_text = arguments.old_text or before or ""
        whole = old_text.strip() == (before or "").strip()
        spoken = spoken_change(message, before or "")
        if spoken and misses_change(spoken[0], spoken[1], content):
            corrected, content = spoken[1], spoken[2]
        # 문장 전체를 말한 그대로 바꾸는 요청이면 되살리지 않는다.
        elif not (whole and content.strip() in _quoted_phrases(message)):
            content, restored = _keep_unasked(old_text, content, message)
        if arguments.old_text is not None and not corrected:
            content = _replace_part(before or "", arguments.old_text, content)
    if arguments.action == "update" and len(content.encode("utf-16-le")) // 2 > 500:
        raise ToolDispatchError(
            "content_too_long", "바꾼 뒤 문장이 500자를 넘습니다. 더 짧게 바꾸세요."
        )
    if old_item and any(item.get("parent_item_id") == old_item["item_id"] for item in items):
        raise ToolDispatchError(
            "draft_dependency_conflict", "기존 변경을 참조하는 작업을 먼저 확인해 주세요."
        )

    # 같은 값이면 추가하지 않고, 원래 값으로 되돌린 경우 저장 전 수정만 제외한다.
    if content == before:
        status = "unchanged"
    elif content == target.content:
        items.remove(old_item)
        status = "unstaged"
    else:
        change = CommitUpdateItem(
            item_id=checked.item_id,
            target_id=target_id,
            content=content,
            explicit_request=arguments.explicit_request,
        ).model_dump(mode="json", exclude_none=True)
        if old_item:
            items[items.index(old_item)] = change
        else:
            items.append(change)
        status = "staged"

    draft = DraftState.model_validate(
        {
            **context.draft.model_dump(mode="json"),
            "version": context.draft.version + 1,
            "items": items,
        }
    )
    draft = record_edit_call(draft, checked)
    note: dict[str, JsonValue] = {}
    if corrected:
        note["note"] = (
            f"보낸 새 표현이 사용자가 말한 것과 달라 사용자가 말한 그대로 '{corrected}'로 바꿨습니다. "
            "수정은 끝났으니 다시 호출하지 말고 바꾼 표현을 알려주세요."
        )
    if restored:
        note["note"] = (
            f"사용자가 빼라고 하지 않은 '{restored}'는 그대로 두고 바꿨습니다. 수정은 끝났으니 다시 호출하거나 "
            "바꿔도 되는지 묻지 말고, 이 말을 남겨 두었다고 함께 알려주세요."
        )
    if status == "unchanged":
        note["note"] = (
            "보낸 문장이 저장된 문장과 똑같아 바뀐 것이 없습니다. 사용자가 요청한 표현이 before에 글자 그대로 "
            "있을 때만 이미 되어 있다고 답하세요. 없으면 old_text에 바꿀 부분, content에 새 표현을 넣어 다시 호출하세요."
        )
    return ToolResult(
        data={
            "status": status,
            "item_id": checked.item_id if status == "staged" else None,
            "target_id": target_id,
            "before": before,
            "after": content,
            **note,
        },
        draft=draft,
    )
