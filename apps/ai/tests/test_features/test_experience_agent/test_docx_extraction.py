"""프로그램 설명: DOCX 시각 요소 판별·파서·PDF 변환 추출 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 판별 실패·본문 순서·표·변경 추적·변환 실패·글자 손실과 변환본 페이지 검증, 추출기 닫힘 정리·Strict OOXML·기호 판별 검증 [FO-248] |
"""

import asyncio
import io
import os
import shutil
import time
import zipfile

import pytest

from features.experience_agent.integrations.files.extraction import office as office_conversion
from features.experience_agent.integrations.files.extraction.docx import (
    DocxExtractionError,
    docx_has_visuals,
    extract_docx_text_units,
    extract_docx_visual_units,
)

W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
CONTENT_TYPES = (
    '<?xml version="1.0" encoding="UTF-8"?>'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" '
    'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    "</Types>"
)
RELS = (
    '<?xml version="1.0" encoding="UTF-8"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" '
    'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
    'Target="word/document.xml"/></Relationships>'
)


def p(text):
    return f'<w:p><w:r><w:t xml:space="preserve">{text}</w:t></w:r></w:p>'


def docx(body, *, extra=None):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("[Content_Types].xml", CONTENT_TYPES)
        archive.writestr("_rels/.rels", RELS)
        archive.writestr(
            "word/document.xml",
            f'<?xml version="1.0" encoding="UTF-8"?><w:document {W}><w:body>{body}</w:body></w:document>',
        )
        for name, content in (extra or {}).items():
            archive.writestr(name, content)
    out.seek(0)
    return out


def text_of(units):
    return "".join(u.text for u in units)


def test_text_only_docx_has_no_visuals_and_keeps_position():
    source = docx(p("가") + p("나"))
    source.seek(5)
    assert docx_has_visuals(source) is False
    assert source.tell() == 0


@pytest.mark.parametrize(
    "body,extra",
    [
        ("<w:p><w:r><w:drawing/></w:r></w:p>", None),
        ("<w:p><w:r><w:pict/></w:r></w:p>", None),
        ("<w:p><w:r><w:object/></w:r></w:p>", None),
        (
            '<w:p><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"/></w:p>',
            None,
        ),
        (p("본문"), {"word/media/image1.png": b"png"}),
        (p("본문"), {"word/header1.xml": f"<w:hdr {W}><w:p><w:r><w:drawing/></w:r></w:p></w:hdr>"}),
    ],
)
def test_visual_elements_are_detected(body, extra):
    assert docx_has_visuals(docx(body, extra=extra)) is True


def zip_with(name, content):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr(name, content)
    out.seek(0)
    return out


@pytest.mark.parametrize(
    "source",
    [
        io.BytesIO(b"not a zip"),
        zip_with("other.xml", "<a/>"),
        zip_with("word/document.xml", "<broken"),
    ],
    ids=["not_zip", "no_body", "broken_xml"],
)
def test_undetectable_docx_is_failure_not_text_only(source):
    with pytest.raises(DocxExtractionError) as error:
        docx_has_visuals(source)
    assert error.value.code == "docx_image_detection_failed"


def test_parser_keeps_order_tables_breaks_and_drops_deleted_text():
    body = (
        p("첫 문단")
        + "<w:tbl><w:tr><w:tc>"
        + p("이름")
        + "</w:tc><w:tc>"
        + p("값")
        + "</w:tc></w:tr><w:tr><w:tc>"
        + p("A")
        + "</w:tc><w:tc>"
        + p("1")
        + p("2")
        + "</w:tc></w:tr></w:tbl>"
        + "<w:p><w:r><w:t>앞</w:t><w:tab/><w:t>뒤</w:t><w:br/><w:t>다음 줄</w:t></w:r>"
        + "<w:del><w:r><w:delText>삭제됨</w:delText></w:r></w:del>"
        + "<w:r><w:instrText>PAGE</w:instrText></w:r></w:p>"
        + p("마지막")
    )
    units = list(extract_docx_text_units(docx(body)))
    assert all(u.location_type == "segment" for u in units)
    assert text_of(units) == "첫 문단\n이름 | 값\nA | 1 2\n앞\t뒤\n다음 줄\n마지막\n"


def test_parser_reads_text_box_once_without_fallback_copy():
    mc = 'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
    v = 'xmlns:v="urn:schemas-microsoft-com:vml"'
    box = f"<w:txbxContent>{p('글상자')}</w:txbxContent>"
    body = (
        f'<w:p><w:r><mc:AlternateContent {mc} {v}><mc:Choice Requires="wps"><w:drawing/>{box}'
        f"</mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox>{box}</v:textbox></v:shape>"
        "</w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>"
    )
    assert text_of(extract_docx_text_units(docx(body))).count("글상자") == 1


def test_parser_appends_notes_and_repeated_headers_once():
    header = f"<w:hdr {W}>{p('회사 머리글')}</w:hdr>"
    units = list(
        extract_docx_text_units(
            docx(
                p("본문"),
                extra={
                    "word/footnotes.xml": f"<w:footnotes {W}><w:footnote>{p('각주 내용')}</w:footnote></w:footnotes>",
                    "word/header1.xml": header,
                    "word/header2.xml": header,
                },
            )
        )
    )
    assert text_of(units) == "본문\n\n각주 내용\n\n회사 머리글\n"


def test_parser_splits_long_docx_into_segments():
    units = list(
        extract_docx_text_units(docx("".join(p(f"문장 {i}.") for i in range(40))), target_chars=50)
    )
    assert len(units) > 1
    assert [u.unit_no for u in units] == list(range(1, len(units) + 1))
    assert "문장 39." in units[-1].text


def test_parser_rejects_broken_docx():
    with pytest.raises(DocxExtractionError) as error:
        list(extract_docx_text_units(io.BytesIO(b"broken")))
    assert error.value.code == "invalid_docx"


def fake_soffice(tmp_path, script):
    path = tmp_path / "fake_soffice"
    path.write_text("#!/bin/sh\n" + script)
    path.chmod(0o755)
    return path


@pytest.mark.asyncio
async def test_conversion_failure_and_missing_converter(tmp_path, monkeypatch):
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, "exit 1\n")))
    with pytest.raises(DocxExtractionError) as error:
        [u async for u in extract_docx_visual_units(docx(p("x")))]
    assert error.value.code == "docx_conversion_failed"

    monkeypatch.delenv("LIBREOFFICE_PATH")
    monkeypatch.setattr(office_conversion.shutil, "which", lambda name: None)
    with pytest.raises(DocxExtractionError) as error:
        [u async for u in extract_docx_visual_units(docx(p("x")))]
    assert error.value.code == "docx_converter_unavailable"


@pytest.mark.asyncio
async def test_conversion_timeout_kills_process_group(tmp_path, monkeypatch):
    marker = tmp_path / "child.pid"
    script = f"sleep 30 &\necho $! > {marker}\nwait\n"
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, script)))
    start = time.monotonic()
    with pytest.raises(DocxExtractionError) as error:
        [u async for u in extract_docx_visual_units(docx(p("x")), timeout_seconds=1)]
    assert error.value.code == "docx_conversion_timeout"
    assert time.monotonic() - start < 10
    await asyncio.sleep(0.2)
    with pytest.raises(ProcessLookupError):
        os.kill(int(marker.read_text()), 0)


@pytest.mark.asyncio
async def test_converted_pages_use_converted_location(tmp_path, monkeypatch):
    import pypdfium2 as pdfium

    with pdfium.PdfDocument.new() as pdf:
        pdf.new_page(30, 30).close()
        pdf.new_page(30, 30).close()
        pdf.save(tmp_path / "made.pdf")
    script = 'out=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--outdir" ] && out="$2"; shift; done\n'
    script += f'mkdir -p "$out" && cp {tmp_path / "made.pdf"} "$out/input.pdf"\n'
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, script)))
    calls = []

    async def runner(path):
        calls.append(path.name)
        return {"status": "completed", "text": f"{path.name} 글자"}

    units = [u async for u in extract_docx_visual_units(docx(p("x")), runner=runner)]
    assert [u.location_type for u in units] == ["converted_page", "converted_page"]
    assert calls == ["page-1.pdf", "page-2.pdf"]


@pytest.mark.asyncio
async def test_conversion_that_lost_letters_is_rejected(tmp_path, monkeypatch):
    import pypdfium2 as pdfium

    with pdfium.PdfDocument.new() as pdf:
        pdf.new_page(30, 30).close()
        pdf.save(tmp_path / "blank.pdf")
    script = 'out=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--outdir" ] && out="$2"; shift; done\n'
    script += f'mkdir -p "$out" && cp {tmp_path / "blank.pdf"} "$out/input.pdf"\n'
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, script)))
    with pytest.raises(DocxExtractionError) as error:
        [
            u
            async for u in extract_docx_visual_units(
                docx(p("한글 본문이 충분히 긴 문서입니다." * 3))
            )
        ]
    assert error.value.code == "docx_conversion_text_lost"


@pytest.mark.asyncio
@pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice가 설치되지 않았습니다.")
async def test_real_libreoffice_keeps_korean_text(tmp_path):
    import pypdfium2 as pdfium

    from features.experience_agent.integrations.files.extraction.docx import convert_docx_to_pdf

    sentence = "한글 변환 확인 문장입니다"
    source = docx(p(sentence) + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' + p("둘째 쪽"))
    pdf = await convert_docx_to_pdf(source, tmp_path)
    document = pdfium.PdfDocument(pdf)
    try:
        assert len(document) == 2
        page = document[0]
        text_page = page.get_textpage()
        assert sentence in text_page.get_text_range()
        text_page.close()
        page.close()
    finally:
        document.close()


@pytest.mark.asyncio
async def test_converted_flag_requires_pdf():
    from features.experience_agent.integrations.files.extraction.visual import extract_visual_units

    with pytest.raises(ValueError):
        [
            u
            async for u in extract_visual_units(
                io.BytesIO(b""), content_type="image/png", converted=True
            )
        ]


@pytest.mark.asyncio
async def test_closing_docx_visual_units_cancels_inner_visual_tasks(tmp_path, monkeypatch):
    """DOCX 시각 추출 반복자를 닫으면 내부 페이지 추출 작업도 즉시 취소되고 정리된다."""
    import pypdfium2 as pdfium

    with pdfium.PdfDocument.new() as pdf:
        for _ in range(3):
            pdf.new_page(30, 30).close()
        pdf.save(tmp_path / "made.pdf")
    script = 'out=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--outdir" ] && out="$2"; shift; done\n'
    script += f'mkdir -p "$out" && cp {tmp_path / "made.pdf"} "$out/input.pdf"\n'
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, script)))
    cancelled = []

    async def runner(path):
        try:
            await asyncio.sleep(0 if path.stem == "page-1" else 10)
        except asyncio.CancelledError:
            cancelled.append(path.stem)
            raise
        return {"status": "completed", "text": "첫 쪽"}

    stream = extract_docx_visual_units(docx(p("x")), runner=runner)
    first = await anext(stream)
    await stream.aclose()
    assert first.text == "첫 쪽"
    assert sorted(cancelled) == ["page-2", "page-3"]


def test_strict_docx_namespace_and_symbol_tag_handling():
    """Strict OOXML 본문을 추출하고 w:sym 체크 기호는 시각 요소로 분류한다."""
    strict_w = 'xmlns:w="http://purl.oclc.org/ooxml/wordprocessingml/main"'
    strict_out = io.BytesIO()
    with zipfile.ZipFile(strict_out, "w") as archive:
        archive.writestr(
            "word/document.xml",
            f"<w:document {strict_w}><w:body>"
            "<w:p><w:r><w:t>Strict 본문 문단</w:t></w:r></w:p>"
            "</w:body></w:document>",
        )
    strict_out.seek(0)
    assert docx_has_visuals(strict_out) is False
    assert text_of(extract_docx_text_units(strict_out)) == "Strict 본문 문단\n"

    sym_doc = docx('<w:p><w:r><w:sym w:font="Wingdings" w:char="F0FE"/><w:t>항목</w:t></w:r></w:p>')
    assert docx_has_visuals(sym_doc) is True
