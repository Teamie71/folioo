"""프로그램 설명: 경험 정리 리뷰에서 발견한 숫자·파일 선택 회귀 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.22
"""

import pytest

from features.experience_agent.tools.experience_organize.planning.fact_guard import (
    unsupported_tokens,
)
from features.experience_agent.tools.experience_organize.planning.planner import _norm
from features.experience_agent.tools.experience_organize.planning.reconcile import preserves_content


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


def test_preserving_a_number_does_not_accept_it_as_part_of_a_different_number():
    assert preserves_content("8% 개선", "8% 개선 / 검수 자동화")
    # 구분자로 떨어진 다음 숫자는 정규화 뒤 붙어 보여도 다른 숫자의 일부가 아니다.
    assert preserves_content("처리 건수 5", "처리 건수 5 / 2026년 기준")
    assert not preserves_content("처리 건수 5", "처리 건수 52026년 기준")
    assert not preserves_content("8% 개선", "18% 개선 / 검수 자동화")
    assert not preserves_content("8", "80")
    assert not preserves_content("8", "18")
    assert not preserves_content("8", "8.5")
    assert not preserves_content("8", "3.8")
    assert not preserves_content("8", "-8")


@pytest.mark.parametrize("value", ["1-8%", "1 -8%", "1- 8%", "1 - 8%"])
def test_negative_number_is_not_a_positive_range_endpoint(value):
    assert not preserves_content("-8%", value)


@pytest.mark.parametrize("value", ["3--8%", "3 - -8%", "3~-8%"])
def test_negative_number_in_a_range_is_still_preserved(value):
    assert preserves_content("-8%", value)


def test_range_comparisons_keep_the_sign_of_each_endpoint():
    assert not preserves_content("3-8%", "3--8%")
    assert not preserves_content("3--8%", "3-8%")
    assert preserves_content("3--8%", "3 - -8%")
    assert preserves_content("-8%", "1-8%와 별도로 -8% 감소")


@pytest.mark.parametrize("unit", ["%", "명", "개월"])
@pytest.mark.parametrize("separator", ["-", " -", "- ", " - "])
def test_range_with_units_on_both_sides_is_not_a_negative_number(unit, separator):
    value = f"1{unit}{separator}8{unit}"
    assert unsupported_tokens(f"8{unit}", [value]) == ()
    assert unsupported_tokens(f"-8{unit}", [value]) == ("-8",)
    assert not preserves_content(f"-8{unit}", value)


@pytest.mark.parametrize("unit", ["%", "명", "개월"])
@pytest.mark.parametrize("separator", ["--", " - -", "~-"])
def test_range_with_units_can_really_contain_a_negative_number(unit, separator):
    value = f"1{unit}{separator}8{unit}"
    assert unsupported_tokens(f"-8{unit}", [value]) == ()
    assert preserves_content(f"-8{unit}", value)


@pytest.mark.parametrize(
    "before,after",
    [
        ("1-8%", "1 - 8%"),
        ("1%-8%", "1% - 8%"),
        ("1명-8명", "1명 - 8명"),
        ("3--8%", "3 - -8%"),
    ],
)
def test_range_spacing_does_not_change_the_numbers(before, after):
    assert preserves_content(before, after)
    assert preserves_content(after, before)


def test_separate_lines_do_not_turn_a_negative_into_a_range():
    assert unsupported_tokens("-8%", ["1%\n-8%"]) == ()
    assert preserves_content("-8%", "1%\n-8%")
    assert not preserves_content("-8%", "1%-8%")


def test_normalizing_range_separators_does_not_merge_or_flip_numbers():
    assert not preserves_content("1-8%", "18%")
    assert not preserves_content("18%", "1 - 8%")
    assert not preserves_content("1%-8%", "1% - -8%")
    assert not preserves_content("1% - -8%", "1%-8%")


def test_range_from_negative_to_positive_keeps_both_signs():
    source = "-8%-1%"
    assert unsupported_tokens("-8%", [source]) == ()
    assert unsupported_tokens("1%", [source]) == ()
    assert unsupported_tokens("-1%", [source]) == ("-1",)
    assert preserves_content(source, "-8% - 1%")
