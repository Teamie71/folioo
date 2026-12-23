"""프로그램 설명: 준비한 블록 편집이 사용자가 시킨 일인지 LLM으로 확인

LLM은 바꾸려는 내용을 모른 채 사용자의 말만 읽고, 그 결과와 변경안이 같은지는 코드가 비교한다.
바꾸려는 내용을 먼저 보여 주면 그쪽으로 끌려가 판단하기 때문이다. 확인하지 못하면 바꾸지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 되살릴 문장·새 이름·문장 뒤 이동 비교 보완, 따옴표 없이 물은 문장 인식 [FO-256] |
"""

import re
from collections.abc import Sequence
from difflib import SequenceMatcher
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
from features.experience_agent.tools.map_change_lookup.changes import SEPARATOR, DeletedText, clip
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


def _asked_about(talked: str, sentence: str) -> bool:
    """따옴표 없이 "결제 개선을 삭제할까요?"처럼 물은 문장인지 본다. 뒤에 긴 말이 이어지면 다른 문장이다."""
    if not sentence:
        return False
    pattern = r"\s*".join(map(re.escape, sentence))
    return bool(
        re.search(
            rf"(?:^|[^\w\s])\s*{pattern}(?:을|를|은|는)(?:[ \t]+\w+){{1,2}}\?", talked, re.MULTILINE
        )
    )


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


def _compare_restore(
    edit: RequestedEdit, target_id: str | None, deleted: Sequence[DeletedText], message: str
) -> Match:
    """말한 글과 가장 가까운 삭제 문장이 고른 문장인지 본다. 하나로 정할 수 없으면 사용자에게 묻게 한다."""
    chosen = next((item for item in deleted if item.block_id == target_id), None)
    if chosen is None or edit.pointing == "any":
        return "unclear"
    said = compact(edit.refers_to or "").casefold()

    def score(item: DeletedText) -> float:
        text = compact(item.path.split(SEPARATOR)[-1]).casefold()
        if not said or text == said:
            return 2.0 if said else 0.0
        blocks = SequenceMatcher(None, said, text, autojunk=False).get_matching_blocks()
        return sum(block.size for block in blocks if block.size > 1) / len(said)

    # 같은 자리의 같은 문장을 여러 번 지웠으면 어느 기록이든 결과가 같아 경로로 묶는다.
    scores = {item.path: score(item) for item in deleted}
    best = max(scores.values())
    if best:
        found = {path for path, value in scores.items() if value == best}
    elif not said or edit.pointing == "pronoun":
        # "방금 지운 거"처럼 글을 말하지 않았으면 가장 최근에 지운 문장을 뜻한다.
        found = {item.path for item in deleted if item.save == deleted[0].save}
    else:
        return "unclear"
    if chosen.path not in found:
        return "other" if best else "unclear"
    if len(found) > 1:
        # 같은 문장이 여러 곳에 있었으면 사용자가 말한 위치로 가린다.
        spoken = compact(message).casefold()
        found = {
            path
            for path in found
            if any(compact(name).casefold() in spoken for name in path.split(SEPARATOR)[1:-1])
        }
    return "matches" if found == {chosen.path} else "unclear"


def _compare(
    edit: RequestedEdit,
    args: BlockEditInput,
    snapshot: CurrentActivitySnapshot,
    talked: str,
    deleted: Sequence[DeletedText],
    message: str,
) -> Match:
    """사용자가 시킨 편집 하나와 변경안을 비교한다."""
    if args.action == "restore":
        return _compare_restore(edit, args.target_id, deleted, message)
    if args.action in ("create_category", "rename_activity"):
        labels = [args.content or "", FIXED_LABELS.get(args.section_kind or "", "")]
        names = [name for label in labels if (name := compact(label).casefold())]
        said = compact(edit.new_name or "").casefold()
        if not said:
            # 새 이름을 읽지 못했으면 이번 말이나 최근 대화에서 따옴표 등으로 따로 적은 이름만 따른다.
            spoken = f"{message}\n{talked}".casefold()
            return "matches" if any(_names(spoken, name) for name in names) else "unclear"
        return "matches" if any(_same_name(said, name) for name in names) else "other"
    texts = {block.block_id: compact(block.content or "") for block in snapshot.blocks}
    if edit.pointing == "any":
        return "unclear"
    if edit.pointing == "pronoun":
        # 방금 지운 문장을 가리키는데 비슷한 다른 문장을 고른 경우를 걸러낸다.
        target = texts.get(args.target_id or "")
        if not target or not _names(edit.refers_to, target):
            return "unclear"
        if not _names(talked, target) and not _asked_about(talked, target):
            return "unclear"
    elif args.target_id not in edit.ids:
        return "other" if edit.ids else "unclear"
    elif len(edit.ids) > 1 and not _names(edit.refers_to, texts.get(args.target_id, "")):
        return "unclear"
    if args.action == "move":
        if not edit.destination_ids:
            return "unclear"
        # "그 문장 뒤로"처럼 말하면 상위 위치가 아니라 기준 문장을 도착지로 읽는다.
        places = {args.parent_id, args.after_id if args.placement == "after" else None}
        if not places & set(edit.destination_ids):
            return "other"
    return "matches"


def compare_request(
    reading: RequestReading,
    args: BlockEditInput,
    snapshot: CurrentActivitySnapshot,
    recent_turns: Sequence[RecentTurn] = (),
    deleted: Sequence[DeletedText] = (),
    message: str = "",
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
    found = {
        _compare(edit, args, snapshot, talked, deleted, message)
        for edit in edits
        if edit.form == "command"
    }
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
    deleted: Sequence[DeletedText] = (),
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
    match = compare_request(
        reading,
        args,
        snapshot,
        context.recent_turns,
        deleted,
        context.request.user_message or "",
    )
    if match == "unclear":
        raise ToolDispatchError(
            "request_intent_unclear",
            "무엇을 어디로 바꿀지 분명하지 않아 아무것도 바꾸지 않았습니다. 다시 호출하지 말고, 후보를 보여 주며 "
            "어느 것인지 사용자에게 물어보세요.",
        )
    if match == "other" and args.action == "restore":
        listed = "; ".join(
            f"{item.block_id}='{clip(item.path.split(SEPARATOR)[-1])}'" for item in deleted[:10]
        )
        raise ToolDispatchError(
            "wrong_target",
            f"사용자가 말한 문장이 아니어서 되살리지 않았습니다. 삭제한 문장: {listed}. 사용자가 말한 문장의 "
            "ID로 다시 호출하세요.",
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
