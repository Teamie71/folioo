"""프로그램 설명: TXT·Markdown 원문 보존과 분할 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | UTF-8·문장 경계·긴 문장·실패 처리 검증 [FO-248] |
"""

import io

import pytest

from features.experience_agent.integrations.files.extraction.text import (
    TextExtractionError,
    extract_text_units,
)


@pytest.mark.parametrize("content_type", ["text/plain", "text/markdown; charset=utf-8"])
def test_original_text_and_markdown_preserved(content_type):
    original = '\ufeff# 제목\r\n\r\n- 값은 2.5%입니다.\r\n- "확인했나요?" 네!\n\n끝'
    units = list(
        extract_text_units(
            io.BytesIO(original.encode()), content_type=content_type, target_chars=18
        )
    )
    assert "".join(x.text for x in units) == original
    assert [x.unit_no for x in units] == list(range(1, len(units) + 1))
    assert all(x.location_type == "segment" and x.status == "completed" for x in units)
    assert any("2.5%" in x.text for x in units)


def test_sentence_boundary_and_large_sentence():
    original = "가" * 2800 + ". " + "나" * 500 + ". " + "다" * 3200 + "!"
    units = list(extract_text_units(io.BytesIO(original.encode()), content_type="text/plain"))
    assert len(units) == 3
    assert units[0].text == "가" * 2800 + "."
    assert units[1].text == " " + "나" * 500 + "."
    assert units[2].text == " " + "다" * 3200 + "!"
    assert "".join(x.text for x in units) == original


def test_multibyte_text_at_read_boundary():
    original = "a" * 65535 + "한글입니다.\n다음 줄."
    units = list(extract_text_units(io.BytesIO(original.encode()), content_type="text/plain"))
    assert "".join(x.text for x in units) == original


def test_empty_and_whitespace_are_distinguished():
    empty = list(extract_text_units(io.BytesIO(b""), content_type="text/plain"))
    assert len(empty) == 1 and empty[0].status == "empty" and empty[0].text == ""
    spaces = list(extract_text_units(io.BytesIO(b" \r\n"), content_type="text/plain"))
    assert "".join(x.text for x in spaces) == " \r\n" and spaces[0].status == "completed"


@pytest.mark.parametrize(
    "content,code", [(b"\xff", "invalid_utf8"), (b"abc\0def", "unsupported_null_character")]
)
def test_invalid_content_is_rejected_without_leaking_text(content, code):
    with pytest.raises(TextExtractionError) as error:
        list(extract_text_units(io.BytesIO(content), content_type="text/plain"))
    assert error.value.code == code and "abc" not in str(error.value)


def test_unsupported_mime_is_rejected():
    with pytest.raises(TextExtractionError, match="unsupported_content_type"):
        list(extract_text_units(io.BytesIO(b"test"), content_type="application/pdf"))


def test_late_decoding_failure_is_not_a_complete_extraction():
    class Chunks:
        def __init__(self):
            self.chunks = iter(["첫 문장. 두 번째 문장. ".encode(), b"\xff", b""])

        def read(self, _size):
            return next(self.chunks)

    source = Chunks()
    iterator = extract_text_units(source, content_type="text/plain", target_chars=3)
    assert next(iterator).text == "첫 문장."
    with pytest.raises(TextExtractionError, match="invalid_utf8"):
        list(iterator)
