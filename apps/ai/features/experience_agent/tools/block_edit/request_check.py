"""프로그램 설명: 준비한 블록 편집이 사용자가 시킨 일인지 LLM으로 확인

LLM은 바꾸려는 내용을 모른 채 사용자의 말만 읽고, 그 결과와 변경안이 같은지는 코드가 비교한다.
바꾸려는 내용을 먼저 보여 주면 그쪽으로 끌려가 판단하기 때문이다. 확인하지 못하면 바꾸지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
"""

import re
from collections.abc import Sequence
from typing import Literal

from pydantic import JsonValue

from features.experience_agent.agent.context import RecentTurn
from features.experience_agent.integrations.map.map_context import CurrentActivitySnapshot
from features.experience_agent.integrations.map.map_lookup import FIXED_LABELS
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.intent import (
    IntentModel,
    RequestedEdit,
    RequestReading,
    recent_excerpts,
)
from features.experience_agent.tools.spoken_change import compact

# 되돌리기 어렵거나 잘못 알아들으면 다른 내용이 바뀌는 동작.
CHECKED_ACTIONS = ("delete", "move", "restore", "create_category", "rename_activity")
MAP_ITEM_LIMIT = 400
MAP_TEXT_CHARS = 200

Match = Literal["matches", "other", "unclear", "not_requested"]


def build_request_payload(
    context: ToolExecutionContext, snapshot: CurrentActivitySnapshot
) -> dict[str, JsonValue]:
    """바꾸려는 내용은 넣지 않고 사용자의 말을 읽는 데 필요한 것만 담는다."""
    return {
        "activity_name": snapshot.activity.name,
        "map": [
            {
                "id": block.block_id,
                "type": "category" if block.level == 3 else "sentence",
                "under": block.parent_id,
                "text": (block.content or FIXED_LABELS.get(block.kind) or "")[:MAP_TEXT_CHARS],
            }
            for block in snapshot.blocks
            if block.level > 2 and (block.content or block.level == 3)
        ][:MAP_ITEM_LIMIT],
        "recent_conversation": recent_excerpts(context.recent_turns),
        "user_message": context.request.user_message,
    }


def _names(said: str | None, sentence: str) -> bool:
    """말한 글이 이 문장인지 본다. 따옴표로 감싼 것은 괜찮지만 앞뒤에 다른 말이 이어지면 다른 문장이다."""
    if not said or not sentence:
        return False
    # 띄어쓰기 차이만 무시한다.
    pattern = r"\s*".join(map(re.escape, sentence))
    return bool(re.search(rf"(?:^|[^\w\s])\s*{pattern}\s*(?:$|[^\w\s])", said, re.MULTILINE))


def _same_name(said: str, name: str) -> bool:
    """ "협업 카테고리"처럼 종류를 붙여 읽은 이름도 같은 이름으로 본다."""
    return bool(said and name) and (said in name or name in said)


def _cancels(stop: RequestedEdit, edit: RequestedEdit) -> bool:
    """하지 말라는 말이 이 편집을 두고 한 말인지 본다. 무엇인지 말하지 않았으면 모두 취소한 것으로 본다."""
    stopped, asked = (
        [compact(value or "").casefold() for value in (item.new_name, item.refers_to)]
        for item in (stop, edit)
    )
    if set(stop.ids) & set(edit.ids) or any(a and a == b for a, b in zip(stopped, asked)):
        return True
    if stop.kind in ("create_category", "rename_activity"):
        return not stopped[0]
    return not stop.ids and stop.pointing != "named"


def _compare(
    edit: RequestedEdit, args: BlockEditInput, snapshot: CurrentActivitySnapshot, talked: str
) -> Match:
    """사용자가 시킨 편집 하나와 변경안을 비교한다."""
    if args.action == "restore":
        # 되살릴 문장은 삭제 기록에서 이미 확인했다.
        return "matches"
    if args.action in ("create_category", "rename_activity"):
        labels = [args.content or "", FIXED_LABELS.get(args.section_kind or "", "")]
        said = compact(edit.new_name or "").casefold()
        same = any(_same_name(said, compact(label).casefold()) for label in labels)
        return "matches" if not said or same else "other"
    texts = {block.block_id: compact(block.content or "") for block in snapshot.blocks}
    if edit.pointing == "any":
        return "unclear"
    if edit.pointing == "pronoun":
        # 방금 지운 문장을 가리키는데 비슷한 다른 문장을 고른 경우를 걸러낸다.
        target = texts.get(args.target_id or "")
        if not target or not _names(edit.refers_to, target) or not _names(talked, target):
            return "unclear"
    elif args.target_id not in edit.ids:
        return "other" if edit.ids else "unclear"
    elif len(edit.ids) > 1 and not _names(edit.refers_to, texts.get(args.target_id, "")):
        return "unclear"
    if args.action == "move":
        if not edit.destination_ids:
            return "unclear"
        if args.parent_id not in edit.destination_ids:
            return "other"
    return "matches"


def compare_request(
    reading: RequestReading,
    args: BlockEditInput,
    snapshot: CurrentActivitySnapshot,
    recent_turns: Sequence[RecentTurn] = (),
) -> Match:
    """시킨 편집 가운데 하나라도 변경안과 같으면 matches다. 묻거나 말린 말은 세지 않는다."""
    edits = [edit for edit in reading.edits if edit.kind == args.action]
    # 시켰다가 번복한 말을 둘로 나눠 읽었을 수 있다. 대상이 다르면 따로 본다.
    stops = [edit for edit in edits if edit.form == "stop"]
    edits = [edit for edit in edits if not any(_cancels(stop, edit) for stop in stops)]
    talked = "\n".join(
        text
        for turn in recent_turns
        for text in (turn.message.user_message or "", *turn.message.ai_responses)
    )
    found = {_compare(edit, args, snapshot, talked) for edit in edits if edit.form == "command"}
    for match in ("matches", "unclear", "other"):
        if match in found:
            return match
    return "not_requested"


async def check_requested(
    intent: IntentModel,
    args: BlockEditInput,
    context: ToolExecutionContext,
    snapshot: CurrentActivitySnapshot,
    result: ToolResult,
) -> None:
    """시킨 일이 아니거나 대상이 분명하지 않으면 변경안에 넣지 않고 다음에 할 일을 알린다."""
    if args.action not in CHECKED_ACTIONS or result.data.get("status") != "staged":
        return
    reading = await intent.read_request(build_request_payload(context, snapshot))
    if reading is None:
        raise ToolDispatchError(
            "intent_check_failed",
            "요청을 확인하지 못해 아무것도 바꾸지 않았습니다. 바꿨다고 답하지 말고, 잠시 뒤 다시 요청해 "
            "달라고 안내하세요.",
        )
    match = compare_request(reading, args, snapshot, context.recent_turns)
    if match == "unclear":
        raise ToolDispatchError(
            "request_intent_unclear",
            "무엇을 어디로 바꿀지 분명하지 않아 아무것도 바꾸지 않았습니다. 다시 호출하지 말고, 후보를 보여 주며 "
            "어느 것인지 사용자에게 물어보세요.",
        )
    if match == "other":
        raise ToolDispatchError(
            "wrong_target",
            "사용자가 말한 대상이나 위치가 아니어서 바꾸지 않았습니다. experience_lookup search로 맞는 대상을 찾아 "
            "다시 호출하고, 맵에 없으면 없다고 답하세요.",
        )
    if match == "not_requested" and args.action == "restore":
        raise ToolDispatchError(
            "restore_not_requested",
            "사용자가 되살려 달라고 하지 않았습니다. 삭제해 달라는 말이면 experience_lookup으로 지금 맵에 있는 "
            "문장을 찾아 action=delete로 호출하세요.",
        )
    if match == "not_requested":
        raise ToolDispatchError(
            "edit_not_requested",
            "사용자가 시킨 변경이 아니어서 바꾸지 않았습니다. 사용자가 한 말에 맞게 답하세요. 문장이나 카테고리의 "
            "글을 고치라는 말이면 action=update를 쓰세요.",
        )
