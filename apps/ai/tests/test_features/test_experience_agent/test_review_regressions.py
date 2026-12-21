"""프로그램 설명: 경험 정리 리뷰에서 발견한 숫자·파일 선택 회귀 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21
"""

import pytest

from features.experience_agent.tools.experience_organize.fact_guard import unsupported_tokens
from features.experience_agent.tools.experience_organize.planner import _norm


def test_signed_values_and_decimals_remain_distinct():
    assert unsupported_tokens("수익률 3%", ["수익률 -3%"]) == ("3",)
    assert unsupported_tokens("수익률 -3%", ["수익률 -3%"]) == ()
    assert _norm("하루 1.5시간 절감") != _norm("하루 15시간 절감")
    assert _norm("수익률 -3%") != _norm("수익률 3%")


def test_long_unitless_digits_are_handled():
    digits = "7" * 20000
    assert unsupported_tokens("7", [digits]) == ("7",)


@pytest.mark.parametrize("original", ["3-5명", "3 -5명", "3- 5명", "3 - 5명"])
def test_hyphenated_positive_range_does_not_create_negative_number(original):
    assert unsupported_tokens("5명", [original]) == ()
    assert unsupported_tokens("-5명", [original]) == ("-5",)


@pytest.mark.parametrize("original", ["-5--3%", "-5 - -3%", "-5~-3%"])
def test_negative_range_preserves_both_negative_values(original):
    assert unsupported_tokens("-3%", [original]) == ()
    assert unsupported_tokens("3%", [original]) == ("3",)


def test_range_end_still_requires_matching_unit():
    assert unsupported_tokens("5개월", ["3-5명"]) == ("5개월",)
    assert unsupported_tokens("-5명", ["3-5명"]) == ("-5",)


@pytest.mark.parametrize("line_break", ["\n", "\r\n", "\r", "\u2028", "\u2029"])
def test_negative_number_after_line_break_is_not_a_range(line_break):
    original = f"2024{line_break}  -5%"
    assert unsupported_tokens("-5%", [original]) == ()
    assert unsupported_tokens("5%", [original]) == ("5",)


def test_separate_sources_do_not_form_a_range_or_number_with_unit():
    assert unsupported_tokens("-5%", ["2024", "-5%"]) == ()
    assert unsupported_tokens("5%", ["2024", "-5%"]) == ("5",)
    assert unsupported_tokens("3%", ["3", "%"]) == ("3%",)


def test_number_and_unit_do_not_cross_a_line_break():
    assert unsupported_tokens("3%", ["3\n%"]) == ("3%",)


@pytest.mark.parametrize("source, result", [("+3%", "3%"), ("3%", "+3%")])
def test_optional_plus_sign_does_not_change_positive_value(source, result):
    assert unsupported_tokens(result, [source]) == ()
    assert unsupported_tokens("-3%", [source]) == ("-3",)
