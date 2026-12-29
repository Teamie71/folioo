"""프로그램 설명: 카카오 번호 목록의 표시와 답 읽기 검증

작성자: 최진혁
최초 작성일: 2026.12.23
"""

import time
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from features.experience_agent.channels.kakao.selection import (
    RETRY,
    overlap_notice,
    read_numbers,
    read_selection_reply,
    selection_text,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionOption,
    SelectionRequiredEvent,
)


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


@pytest.mark.parametrize(
    ("text", "kind", "ids"),
    [
        ("2", "choose", ("c2",)),
        ("2, 1, 2", "choose", ("c2", "c1")),
        ("전체 선택", "choose", ("c1", "c2")),
        (" 전체선택\n", "choose", ("c1", "c2")),
        ("작업 취소", "cancel", ()),
        # 없는 번호가 섞이거나 번호·버튼이 아닌 말이면 아무것도 고르지 않는다.
        ("0", "invalid", ()),
        ("1, 3", "invalid", ()),
        ("1" * 5000, "invalid", ()),
        ("둘 다", "invalid", ()),
        ("전체 선택 말고 2번만", "invalid", ()),
        ("작업 취소하고 활동 내용 보여줘", "invalid", ()),
    ],
)
def test_only_numbers_and_buttons_are_accepted(text, kind, ids):
    reply = read_selection_reply(text, event("결제", "검수"))
    assert (reply.kind, reply.candidate_ids) == (kind, ids)


@pytest.mark.parametrize("options", [{}, {"head": RETRY}])
def test_every_number_is_visible_within_the_kakao_limit(options):
    long = event(*["가" * 400] * 12, notices=("파일 하나를 읽지 못했어요.",))
    text = selection_text(long, **options)
    assert len(text) <= 1000
    assert all(f"\n{number}. 가" in text for number in range(1, 13))


def test_list_follows_the_agreed_wording():
    text = selection_text(event("결제", "검수", notices=("파일 하나를 읽지 못했어요.",)))
    assert text == (
        "여러 경험을 찾았어요. 정리할 경험의 번호를 보내 주세요.\n\n"
        "1. 결제\n2. 검수\n\n파일 하나를 읽지 못했어요."
    )


def test_overlap_is_explained_by_number():
    assert "2번과" in overlap_notice(event("결제", "검수"), ["c2"])
