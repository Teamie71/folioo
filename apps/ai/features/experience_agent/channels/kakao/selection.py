"""프로그램 설명: 카카오에서 경험 선택 목록을 보여 주고 사용자의 답을 읽기

카카오에는 고르는 화면이 없어 번호 목록을 보내고 답장으로 받는다.
번호와 버튼(전체 선택·작업 취소)만 답으로 받고, 다른 말이 오면 목록을 다시 보여 준다.

작성자: 최진혁
최초 작성일: 2026.12.23
최근 수정일: 2026.12.29

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.28 | 최진혁 | 아주 긴 답도 번호를 바로 읽고, 너무 긴 숫자는 목록에 없는 번호로 처리 [FO-265] |
| 2026.12.29 | 최진혁 | 전체 선택·작업 취소 버튼의 답을 읽고, 번호와 버튼이 아닌 말은 받지 않음 [FO-281] |
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from features.experience_agent.channels.kakao.callback import (
    CANCEL,
    MAX_SUMMARY_CHARS,
    SELECT_ALL,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
)

QUESTION = "여러 경험을 찾았어요. 정리할 경험의 번호를 보내 주세요."
GUIDE = "여러 경험을 선택하려면 1, 2처럼 입력해 주세요."
RETRY = "지금은 정리할 경험을 선택하는 중이에요.\n목록에서 번호를 입력해 주세요."
RETRY_GUIDE = "여러 개를 선택하려면 1, 2처럼 보내 주세요."
MIN_SUMMARY_CHARS = 20

# 답 길이에 제한이 없어, 반복을 겹치지 않게 두어 한 번만 훑고 끝낸다.
_NUMBERS_ONLY = re.compile(r"[\d\s,번]+")
# 이보다 긴 숫자는 정수로 바꾸지 않는다. 0은 목록에 없는 번호다.
MAX_NUMBER_DIGITS = 4
NOT_LISTED = 0


@dataclass(frozen=True)
class SelectionReply:
    """사용자의 답. choose면 고른 후보 ID가 있고, cancel이면 취소하며, invalid면 다시 묻는다."""

    kind: Literal["choose", "cancel", "invalid"]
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


def is_button(utterance: str, label: str) -> bool:
    """버튼(SELECT_ALL·CANCEL)을 눌렀는지. 직접 적은 답은 띄어쓰기가 달라도 된다."""
    return "".join(utterance.split()) == "".join(label.split())


def read_selection_reply(utterance: str, event: SelectionRequiredEvent) -> SelectionReply:
    """목록을 받은 사용자의 답을 읽는다. 없는 번호가 하나라도 있으면 일부만 고르지 않는다."""
    if is_button(utterance, CANCEL):
        return SelectionReply("cancel")
    ids = tuple(candidate.candidate_id for candidate in event.candidates)
    if is_button(utterance, SELECT_ALL):
        return SelectionReply("choose", ids)
    numbers = read_numbers(utterance)
    if numbers is None or not all(1 <= number <= len(ids) for number in numbers):
        return SelectionReply("invalid")
    return SelectionReply("choose", tuple(ids[number - 1] for number in numbers))


def selection_text(event: SelectionRequiredEvent, head: str = QUESTION) -> str:
    """번호 목록. 모든 번호가 카톡 한도 안에 보이도록 긴 요약만 줄인다."""
    room = MAX_SUMMARY_CHARS - len(head) - 2
    limit = max(MIN_SUMMARY_CHARS, room // len(event.candidates) - 6)
    lines = []
    for number, option in enumerate(event.candidates, start=1):
        summary = " ".join(option.summary.split())
        if len(summary) > limit:
            summary = summary[: limit - 1].rstrip() + "…"
        lines.append(f"{number}. {summary}")
    text = f"{head}\n\n" + "\n".join(lines)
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
