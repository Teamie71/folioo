"""프로그램 설명: 카카오에서 경험 선택 목록을 보여 주고 사용자의 답을 읽기

카카오에는 고르는 화면이 없어 번호 목록을 보내고 답장으로 받는다.
숫자나 안내한 "전체 선택"·"그만"만 적은 답은 코드가 읽고, "둘 다"처럼 말로 한 답은 LLM이 뜻을 읽는다.

작성자: 최진혁
최초 작성일: 2026.12.23
최근 수정일: 2026.12.29

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.28 | 최진혁 | 아주 긴 답도 번호를 바로 읽고, 너무 긴 숫자는 목록에 없는 번호로 처리 [FO-265] |
| 2026.12.29 | 최진혁 | "전체 선택"·"그만" 답과 안내 문구 추가 [FO-281] |
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal

from features.experience_agent.channels.kakao.callback import MAX_SUMMARY_CHARS
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
)
from features.experience_agent.tools.intent import IntentModel

QUESTION = "정리할 경험을 골라 주세요."
SELECT_ALL = "전체 선택"
STOP = "그만"
GUIDE = (
    f"{{minutes}}분 안에 번호나 '{SELECT_ALL}'으로 답해 주세요. 예: 1, 2\n"
    f"그만하려면 '{STOP}'이라고 보내 주세요."
)
UNCLEAR = "어떤 경험인지 알 수 없었어요."
MIN_SUMMARY_CHARS = 20

# 답 길이에 제한이 없어, 반복을 겹치지 않게 두어 한 번만 훑고 끝낸다.
_NUMBERS_ONLY = re.compile(r"[\d\s,번]+")
# 이보다 긴 숫자는 정수로 바꾸지 않는다. 0은 목록에 없는 번호다.
MAX_NUMBER_DIGITS = 4
NOT_LISTED = 0


@dataclass(frozen=True)
class SelectionReply:
    """사용자의 답. choose면 고른 후보 ID가 있고, stop이면 그만두며, other면 새 요청이다."""

    kind: Literal["choose", "stop", "other", "unclear"]
    candidate_ids: tuple[str, ...] = ()


def read_numbers(utterance: str) -> tuple[int, ...] | None:
    """숫자만 적은 답이면 번호를 순서대로 돌려준다. 다른 말이 섞이면 None."""
    if not _NUMBERS_ONLY.fullmatch(utterance):
        return None
    numbers = (
        int(value) if len(value) <= MAX_NUMBER_DIGITS else NOT_LISTED
        for value in re.findall(r"\d+", utterance)
    )
    return tuple(dict.fromkeys(numbers)) or None


def is_command(utterance: str, command: str) -> bool:
    """안내한 답(SELECT_ALL·STOP)을 그대로 보냈는지. 띄어쓰기는 달라도 된다."""
    return "".join(utterance.split()) == "".join(command.split())


def _pick(numbers: Sequence[int], event: SelectionRequiredEvent) -> SelectionReply:
    """목록에 없는 번호가 하나라도 있으면 일부만 고르지 않고 다시 묻게 한다."""
    if not numbers or not all(1 <= number <= len(event.candidates) for number in numbers):
        return SelectionReply("unclear")
    chosen = tuple(dict.fromkeys(event.candidates[n - 1].candidate_id for n in numbers))
    return SelectionReply("choose", chosen)


async def read_selection_reply(
    utterance: str, event: SelectionRequiredEvent, intent: IntentModel | None
) -> SelectionReply:
    """목록을 받은 사용자의 답을 읽는다. 뜻을 읽지 못하면 새 요청으로 넘기지 않고 다시 묻는다."""
    if is_command(utterance, SELECT_ALL):
        return SelectionReply("choose", tuple(c.candidate_id for c in event.candidates))
    if is_command(utterance, STOP):
        return SelectionReply("stop")
    numbers = read_numbers(utterance)
    if numbers is not None:
        return _pick(numbers, event)
    reading = (
        await intent.read_choice(
            {
                "user_message": utterance,
                "options": [
                    {"number": number, "summary": option.summary}
                    for number, option in enumerate(event.candidates, start=1)
                ],
            }
        )
        if intent is not None
        else None
    )
    if reading is None or reading.kind == "unclear":
        return SelectionReply("unclear")
    if reading.kind == "choose":
        return _pick(reading.numbers, event)
    return SelectionReply(reading.kind)


def selection_text(event: SelectionRequiredEvent, notice: str | None = None) -> str:
    """번호 목록. 모든 번호가 카톡 한도 안에 보이도록 긴 요약만 줄인다."""
    head = "\n".join(filter(None, (notice, QUESTION)))
    # 다시 보여 줄 때는 남은 시간이 더 짧다. 몇 초 차이로 1분 적게 보이지 않게만 여유를 둔다.
    remaining = (event.expires_at - datetime.now(UTC)).total_seconds() + 10
    guide = GUIDE.format(minutes=max(1, int(remaining // 60)))
    count = len(event.candidates)
    room = MAX_SUMMARY_CHARS - len(head) - len(guide) - 4
    limit = max(MIN_SUMMARY_CHARS, room // count - 6)
    lines = []
    for number, option in enumerate(event.candidates, start=1):
        summary = " ".join(option.summary.split())
        if len(summary) > limit:
            summary = summary[: limit - 1].rstrip() + "…"
        lines.append(f"{number}. {summary}")
    text = f"{head}\n\n" + "\n".join(lines) + f"\n\n{guide}"
    # 파일을 못 읽었다는 안내 등은 목록을 가리지 않을 때만 덧붙인다.
    extra = "\n".join(event.notices)
    return (
        f"{text}\n\n{extra}" if extra and len(text) + len(extra) + 2 <= MAX_SUMMARY_CHARS else text
    )


def overlap_notice(event: SelectionRequiredEvent, candidate_ids: Sequence[str]) -> str:
    """같은 문장을 쓰는 경험을 번호로 알려 함께 고르게 한다."""
    numbers = [
        f"{number}번"
        for number, option in enumerate(event.candidates, start=1)
        if option.candidate_id in candidate_ids
    ]
    return f"고른 경험이 {', '.join(numbers)}과 같은 문장을 써요. 함께 골라 주세요."
