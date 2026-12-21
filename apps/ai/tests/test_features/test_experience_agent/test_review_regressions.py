"""프로그램 설명: 경험 정리 리뷰에서 발견한 숫자·파일 선택 회귀 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21
"""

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
