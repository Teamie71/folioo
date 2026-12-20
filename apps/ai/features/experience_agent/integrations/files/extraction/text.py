"""프로그램 설명: TXT·Markdown 원문 추출과 구간 분할

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | UTF-8 원문 보존 및 문장·줄 경계 구간 분할 [FO-248] |
| 2026.12.18 | 최진혁 | integrations/files 패키지로 이동 [FO-248] |
"""

import codecs
from collections.abc import Iterator
from typing import BinaryIO

from features.experience_agent.storage.file_extraction import ExtractionUnit

TARGET_SEGMENT_CHARS = 3_000
_READ_SIZE = 65_536
_END_MARKS = frozenset(".!?。！？")
_CLOSING_MARKS = frozenset("\"'”’)]}」』〉》】")


class TextExtractionError(ValueError):
    """원문을 노출하지 않고 텍스트 추출 실패 원인을 전달한다."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


def _characters(source: BinaryIO) -> Iterator[str]:
    """UTF-8을 점진적으로 해독하며 바이트 경계의 한글을 보존한다."""
    decoder = codecs.getincrementaldecoder("utf-8")(errors="strict")
    try:
        while chunk := source.read(_READ_SIZE):
            for char in decoder.decode(chunk):
                if char == "\x00":
                    raise TextExtractionError("unsupported_null_character")
                yield char
        for char in decoder.decode(b"", final=True):
            if char == "\x00":
                raise TextExtractionError("unsupported_null_character")
            yield char
    except UnicodeDecodeError:
        raise TextExtractionError("invalid_utf8") from None


def _sentences(source: BinaryIO) -> Iterator[str]:
    """문장 종료 뒤 공백이나 줄 끝을 경계로 삼고 모든 문자를 보존한다."""
    chars = iter(_characters(source))
    current = next(chars, None)
    if current is None:
        return
    sentence: list[str] = []
    terminal = False
    following = next(chars, None)
    while current is not None:
        sentence.append(current)
        terminal = current in _END_MARKS or (terminal and current in _CLOSING_MARKS)
        boundary = current == "\n" or (terminal and (following is None or following.isspace()))
        if boundary:
            yield "".join(sentence)
            sentence.clear()
            terminal = False
        current = following
        following = next(chars, None)
    if sentence:
        yield "".join(sentence)


def extract_text_units(
    source: BinaryIO, *, content_type: str, target_chars: int = TARGET_SEGMENT_CHARS
) -> Iterator[ExtractionUnit]:
    """원문을 순서대로 반환한다. 소비 완료 전에 예외가 나면 전체 추출은 실패다."""
    mime = content_type.split(";", 1)[0].strip().lower()
    if mime not in ("text/plain", "text/markdown"):
        raise TextExtractionError("unsupported_content_type")
    if target_chars < 1:
        raise ValueError("구간 목표 길이는 1 이상이어야 합니다.")

    segment: list[str] = []
    length = 0
    number = 1
    for sentence in _sentences(source):
        if segment and length + len(sentence) > target_chars:
            yield ExtractionUnit(
                unit_no=number, location_type="segment", text="".join(segment), status="completed"
            )
            number += 1
            segment = []
            length = 0
        segment.append(sentence)
        length += len(sentence)
    if segment:
        yield ExtractionUnit(
            unit_no=number, location_type="segment", text="".join(segment), status="completed"
        )
    elif number == 1:
        yield ExtractionUnit(unit_no=1, location_type="segment", text="", status="empty")
