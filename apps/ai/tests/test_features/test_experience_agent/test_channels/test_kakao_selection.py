"""프로그램 설명: 카카오 번호 목록의 표시와 답 읽기 검증

작성자: 최진혁
최초 작성일: 2026.12.23
"""

import time
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from features.experience_agent.channels.kakao.selection import (
    overlap_notice,
    read_numbers,
    read_selection_reply,
    selection_text,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionOption,
    SelectionRequiredEvent,
)
from features.experience_agent.tools.intent import ChoiceReading
from tests.test_features.test_experience_agent.fake_intent import FakeIntent


def event(*summaries, seconds=300, **options):
    return SelectionRequiredEvent(
        request_id=uuid4(),
        activity_id="200",
        activity_name="인턴",
        selection_id=uuid4(),
        expires_at=datetime.now(UTC) + timedelta(seconds=seconds),
        candidates=tuple(
            SelectionOption(candidate_id=f"c{i}", summary=text)
            for i, text in enumerate(summaries, start=1)
        ),
        **options,
    )


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("1", (1,)),
        ("1번", (1,)),
        ("1, 3", (1, 3)),
        ("1번 3번", (1, 3)),
        ("2 2", (2,)),
        ("번", None),
        ("1번만 빼고", None),
        ("1.5시간", None),
        ("2023년 경험 추가해줘", None),
        (", ,", None),
        ("1" * 5000, (0,)),
    ],
)
def test_only_plain_numbers_are_read_by_code(text, expected):
    assert read_numbers(text) == expected


@pytest.mark.parametrize("text", ["1" * 100_000 + "x", "1, " * 50_000 + "x", " " * 100_000 + "x"])
def test_long_reply_does_not_block_the_server(text):
    started = time.perf_counter()
    assert read_numbers(text) is None
    assert time.perf_counter() - started < 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("text", "choice", "kind", "ids"),
    [
        ("2", None, "choose", ("c2",)),
        ("0", None, "unclear", ()),
        ("1, 3", None, "unclear", ()),
        ("1" * 5000, None, "unclear", ()),
        # 안내한 답은 AI 판단이 없어도 모두 고른다.
        ("전체 선택", None, "choose", ("c1", "c2")),
        (" 전체선택\n", None, "choose", ("c1", "c2")),
        # 다른 말이 섞이면 AI가 뜻을 읽는다.
        ("전체 선택 말고 2번만", ChoiceReading(kind="choose", numbers=[2]), "choose", ("c2",)),
        ("둘 다", ChoiceReading(kind="choose", numbers=[2, 1]), "choose", ("c2", "c1")),
        # 판단이 실패했거나 없는 번호를 돌려주면 아무것도 고르지 않는다.
        ("둘 다", None, "unclear", ()),
        ("그거", ChoiceReading(kind="choose", numbers=[7]), "unclear", ()),
        ("그거", ChoiceReading(kind="choose"), "unclear", ()),
        # "그만"은 안내한 답이라 AI 판단이 없어도 그만둔다.
        ("그만", None, "stop", ()),
        ("이건 정리 안 할래", ChoiceReading(kind="stop"), "stop", ()),
        ("그만하고 활동 내용 보여줘", ChoiceReading(kind="other"), "other", ()),
    ],
)
async def test_reply_is_read_safely(text, choice, kind, ids):
    intent = FakeIntent()
    intent.choice = choice
    reply = await read_selection_reply(text, event("결제", "검수"), intent)
    assert (reply.kind, reply.candidate_ids) == (kind, ids)


def test_every_number_is_visible_within_the_kakao_limit():
    text = selection_text(event(*["가" * 400] * 12, notices=("파일 하나를 읽지 못했어요.",)))
    assert len(text) <= 1000
    assert (
        all(f"\n{number}. 가" in text for number in range(1, 13))
        and "번호나 '전체 선택'으로 답해" in text
    )
    assert "'그만'이라고 보내" in text


def test_remaining_time_and_notices_are_shown():
    text = selection_text(event("결제", notices=("파일 하나를 읽지 못했어요.",)))
    assert "5분 안에" in text and text.endswith("파일 하나를 읽지 못했어요.")
    assert "2분 안에" in selection_text(event("결제", seconds=130))


def test_overlap_is_explained_by_number():
    assert "2번과" in overlap_notice(event("결제", "검수"), ["c2"])
