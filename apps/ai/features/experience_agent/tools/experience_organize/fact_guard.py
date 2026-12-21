"""프로그램 설명: 변경안 문장의 지어낸 숫자·영문 이름 검사

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 다듬은 문장의 숫자·영문 이름이 근거 원문에 있는지 검사 [FO-252] |
| 2026.12.21 | 최진혁 | 단위가 붙은 숫자(3개월·480명)는 단위까지 같은지 검사 [FO-252] |

## 역할

변경안은 원문을 다듬어 쓸 수 있다(예: "하루 2시간을 줄였다" → "일 2시간 단축").
대신 원문에 없는 숫자·영문 이름(GA4, Figma 등)이 생기면 지어낸 사실로 보고 거절한다.

- 숫자는 쉼표를 지운 값으로 비교한다("1,200" = "1200").
- 단위가 붙은 숫자는 단위까지 같아야 한다. 원문에 "3명"만 있으면 "3개월"은 지어낸 값이다.
- 한글 고유명사·의미 변화는 코드로 판별하지 않는다. 프롬프트와 수동 평가로 확인한다.
"""

import re
from collections.abc import Iterable, Iterator

_NUMBER = re.compile(r"[+-]?\d+(?:[.,]\d+)*")
_UNITS = "개월|년|주|일|시간|분|초|명|건|개|회|배|원|위|등|차|%|ms|MB|GB|만|천|억"
_UNIT_AFTER = re.compile(rf"[^\S\r\n\v\f\x85\u2028\u2029]*({_UNITS})")
_LATIN = re.compile(r"[A-Za-z][A-Za-z0-9+#]*(?:[.\-][A-Za-z0-9+#]+)*")
_LINE_BREAKS = "\r\n\v\f\x85\u2028\u2029"


def number_spans(text: str) -> Iterator[tuple[str, int, int]]:
    """범위 구분과 부호를 구분한 숫자 및 원문 위치를 반환한다."""
    previous_end: int | None = None
    for match in _NUMBER.finditer(text):
        value = match.group()
        if value.startswith("-"):
            before = match.start() - 1
            while before >= 0 and text[before].isspace() and text[before] not in _LINE_BREAKS:
                before -= 1
            previous_unit = (
                _UNIT_AFTER.match(text, previous_end) if previous_end is not None else None
            )
            current_unit = _UNIT_AFTER.match(text, match.end())
            same_unit_range = False
            if previous_unit is not None and current_unit is not None:
                between = text[previous_unit.end() : match.start()]
                same_unit_range = (
                    previous_unit.group(1).lower() == current_unit.group(1).lower()
                    and previous_unit.end() <= match.start()
                    and all(char.isspace() and char not in _LINE_BREAKS for char in between)
                )
            if (before >= 0 and text[before].isdigit()) or same_unit_range:
                value = value[1:]
        yield value.lstrip("+").replace(",", ""), match.start(), match.end()
        previous_end = match.end()


def _numbers(text: str) -> set[str]:
    return {value for value, _, _ in number_spans(text)}


def _with_units(text: str) -> set[str]:
    result = set()
    for number, _, end in number_spans(text):
        unit = _UNIT_AFTER.match(text, end)
        if unit:
            result.add(number + unit.group(1).lower())
    return result


def _latin(text: str) -> set[str]:
    return {match.lower() for match in _LATIN.findall(text)}


def unsupported_tokens(content: str, allowed_texts: Iterable[str]) -> tuple[str, ...]:
    """근거 원문 어디에도 없는 숫자·영문 이름. 비어 있으면 통과다."""
    allowed_numbers: set[str] = set()
    allowed_latin: set[str] = set()
    allowed_units: set[str] = set()
    for text in allowed_texts:
        allowed_numbers.update(_numbers(text))
        allowed_latin.update(_latin(text))
        allowed_units.update(_with_units(text))
    missing = sorted(_numbers(content) - allowed_numbers) + sorted(_latin(content) - allowed_latin)
    # 숫자 자체가 없으면 위에서 이미 걸렸다. 원문에 있는 숫자에 다른 단위를 붙인 경우만 더한다.
    missing += sorted(
        token
        for token in _with_units(content) - allowed_units
        if _numbers(token) <= allowed_numbers
    )
    return tuple(missing)
