"""프로그램 설명: PPTX 슬라이드 시각 추출 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 슬라이드 글자 수·숨긴 슬라이드·발표자 노트 포함·깨진 노트 건너뜀·발표 순서·변환 실패 코드·실제 변환 한글 유지 검증, 루트 기준 관계 경로 검증 [FO-248] |
"""

import io
import shutil
import subprocess
import zipfile

import pypdfium2 as pdfium
import pytest

from features.experience_agent.integrations.files.extraction.office import OfficeExtractionError
from features.experience_agent.integrations.files.extraction.pptx import (
    NOTES_HEADING,
    PPTX_PDF_FILTER,
    convert_pptx_to_pdf,
    extract_pptx_units,
    pptx_slide_letters,
    pptx_slide_notes,
)
from features.experience_agent.storage.file_extraction import ExtractionUnit

P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'


def slide(text, *, hidden=False):
    show = ' show="0"' if hidden else ""
    return (
        f"<p:sld {P} {A}{show}><p:cSld><p:spTree><p:sp><p:txBody>"
        f"<a:p><a:r><a:t>{text}</a:t></a:r></a:p>"
        "</p:txBody></p:sp></p:spTree></p:cSld></p:sld>"
    )


REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def notes_slide(text):
    """슬라이드 그림·번호 자리와 노트 본문(body) 자리가 있는 노트."""
    holder = '<p:sp><p:nvSpPr><p:cNvPr id="{i}" name=""/><p:cNvSpPr/><p:nvPr><p:ph type="{t}"/></p:nvPr></p:nvSpPr>{body}</p:sp>'
    paragraphs = "".join(f"<a:p><a:r><a:t>{line}</a:t></a:r></a:p>" for line in text.split("\n"))
    return (
        f"<p:notes {P} {A}><p:cSld><p:spTree>"
        + holder.format(i=2, t="sldImg", body="")
        + holder.format(i=3, t="body", body=f"<p:txBody>{paragraphs}</p:txBody>")
        + holder.format(
            i=4, t="sldNum", body="<p:txBody><a:p><a:r><a:t>7</a:t></a:r></a:p></p:txBody>"
        )
        + "</p:spTree></p:cSld></p:notes>"
    )


def pptx(*slides, notes=None, order=None):
    """notes는 {슬라이드 파일 번호: 노트}, order는 발표 순서의 슬라이드 파일 번호다."""
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        for n, body in enumerate(slides, 1):
            archive.writestr(f"ppt/slides/slide{n}.xml", body)
        for n, text in (notes or {}).items():
            archive.writestr(f"ppt/notesSlides/notesSlide{n}.xml", notes_slide(text))
            archive.writestr(
                f"ppt/slides/_rels/slide{n}.xml.rels",
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                f'<Relationship Id="rId1" Type="{REL}/notesSlide" Target="../notesSlides/notesSlide{n}.xml"/>'
                "</Relationships>",
            )
        if order:
            ids = "".join(
                f'<p:sldId id="{255 + k}" r:id="rId{n}"/>' for k, n in enumerate(order, 1)
            )
            archive.writestr(
                "ppt/presentation.xml",
                f'<p:presentation {P} xmlns:r="{REL}"><p:sldIdLst>{ids}</p:sldIdLst></p:presentation>',
            )
            rels = "".join(
                f'<Relationship Id="rId{n}" Target="slides/slide{n}.xml"/>' for n in order
            )
            archive.writestr(
                "ppt/_rels/presentation.xml.rels",
                f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{rels}</Relationships>',
            )
    out.seek(0)
    return out


def fake_soffice(tmp_path, pdf_pages):
    """--outdir에 정해진 PDF를 만들어 두는 가짜 변환기."""
    made = tmp_path / "made.pdf"
    with pdfium.PdfDocument.new() as pdf:
        for _ in range(pdf_pages):
            pdf.new_page(30, 30).close()
        pdf.save(made)
    path = tmp_path / "fake_soffice"
    script = 'out=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--outdir" ] && out="$2"; shift; done\n'
    script = f'echo "$@" > {tmp_path / "args.txt"}\n' + script
    script += f'mkdir -p "$out" && cp {made} "$out/input.pdf"\n'
    path.write_text("#!/bin/sh\n" + script)
    path.chmod(0o755)
    return path


def test_slide_letters_include_hidden_slides_but_not_notes():
    source = pptx(
        slide("보이는 슬라이드"), slide("숨긴 슬라이드 글자", hidden=True), notes={1: "노트"}
    )
    assert pptx_slide_letters(source) == len("보이는슬라이드숨긴슬라이드글자")
    assert source.tell() == 0


def test_notes_follow_presentation_order_and_skip_placeholders():
    # 파일 번호가 아니라 발표 순서로 번호를 매기고, 노트의 슬라이드 번호 자리(7)는 뺀다.
    source = pptx(
        slide("a"),
        slide("b"),
        slide("c"),
        notes={1: "첫 노트\n둘째 줄", 3: "셋째"},
        order=[3, 1, 2],
    )
    assert pptx_slide_notes(source) == {1: "셋째", 2: "첫 노트\n둘째 줄"}
    assert source.tell() == 0


def test_broken_notes_are_skipped_and_unlisted_slides_are_not_counted():
    source = pptx(
        slide("첫장"),
        slide("둘째"),
        slide("목록에 없는 남은 슬라이드"),
        notes={1: "정상", 2: "깨짐"},
        order=[1, 2],
    )
    broken = io.BytesIO()
    with zipfile.ZipFile(source) as original, zipfile.ZipFile(broken, "w") as copy:
        for item in original.infolist():
            data = original.read(item.filename)
            copy.writestr(item, b"<broken" if item.filename.endswith("notesSlide2.xml") else data)
    broken.seek(0)
    # 깨진 노트 하나 때문에 파일 전체를 실패시키지 않는다.
    assert pptx_slide_notes(broken) == {1: "정상"}
    # 발표 목록에 없는 슬라이드 파일은 변환되지 않으므로 글자 검사에서 뺀다.
    assert pptx_slide_letters(broken) == len("첫장둘째")


def test_root_relative_relationships_are_normalized():
    """선행 슬래시가 있는 루트 상대 관계도 ZIP 항목 이름으로 정규화해 읽는다."""
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("ppt/slides/slide1.xml", slide("첫장"))
        archive.writestr("ppt/slides/slide2.xml", slide("둘째장"))
        archive.writestr("ppt/notesSlides/notesSlide1.xml", notes_slide("루트 상대 노트"))
        archive.writestr(
            "ppt/slides/_rels/slide1.xml.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            f'<Relationship Id="rId1" Type="{REL}/notesSlide" Target="/ppt/notesSlides/notesSlide1.xml"/>'
            "</Relationships>",
        )
        archive.writestr(
            "ppt/presentation.xml",
            f'<p:presentation {P} xmlns:r="{REL}"><p:sldIdLst>'
            '<p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/>'
            "</p:sldIdLst></p:presentation>",
        )
        archive.writestr(
            "ppt/_rels/presentation.xml.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Target="/ppt/slides/slide1.xml"/>'
            '<Relationship Id="rId2" Target="/ppt/slides/slide2.xml"/>'
            "</Relationships>",
        )
    out.seek(0)
    assert pptx_slide_notes(out) == {2: "루트 상대 노트"}
    assert pptx_slide_letters(out) == len("둘째장첫장")


def test_invalid_pptx_has_code():
    with pytest.raises(OfficeExtractionError) as error:
        pptx_slide_letters(io.BytesIO(b"not a zip"))
    assert error.value.code == "invalid_pptx"


@pytest.mark.asyncio
async def test_slides_are_converted_pages(tmp_path, monkeypatch):
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, 2)))

    async def runner(path):
        return {"status": "completed", "text": path.stem}

    # 글자 수가 검사 기준(20자)보다 적어 빈 PDF도 통과한다.
    source = pptx(slide("a"), slide("b", hidden=True), notes={2: "숨긴 장의 노트"})
    units = [u async for u in extract_pptx_units(source, runner=runner)]
    # 숨긴 슬라이드도 일반 슬라이드로 추출하고, 노트는 그 슬라이드 글 뒤에 붙인다.
    assert [(u.unit_no, u.location_type, u.text) for u in units] == [
        (1, "converted_page", "page-1"),
        (2, "converted_page", f"page-2\n\n{NOTES_HEADING}\n숨긴 장의 노트"),
    ]
    assert PPTX_PDF_FILTER in (tmp_path / "args.txt").read_text()
    # 이어 추출할 때 저장본에는 노트를 다시 붙이지 않는다.
    again = [
        u async for u in extract_pptx_units(source, runner=runner, existing_units={2: units[1]})
    ]
    assert again[1] == units[1]


@pytest.mark.asyncio
async def test_notes_on_empty_and_failed_slides(tmp_path, monkeypatch):
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, 2)))

    async def runner(path):
        if path.stem == "page-1":
            return {"status": "empty", "text": ""}
        raise RuntimeError("model down")

    source = pptx(slide("a"), slide("b"), notes={1: "말로만 설명한 내용", 2: "실패한 장 노트"})
    units = [u async for u in extract_pptx_units(source, runner=runner)]
    # 그림만 있는 장이라도 노트가 있으면 읽을 글이 된다.
    assert (units[0].status, units[0].text) == ("completed", f"{NOTES_HEADING}\n말로만 설명한 내용")
    # 실패한 장은 다시 추출해야 하므로 그대로 둔다.
    assert units[1].status == "failed" and units[1].text == ""
    assert isinstance(units[1], ExtractionUnit)


@pytest.mark.asyncio
async def test_conversion_codes_use_pptx_prefix(tmp_path, monkeypatch):
    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, 1)))
    with pytest.raises(OfficeExtractionError) as error:
        await convert_pptx_to_pdf(
            pptx(slide("글자가 사라지면 안 되는 긴 슬라이드 문장" * 2)), tmp_path
        )
    assert error.value.code == "pptx_conversion_text_lost"

    broken = tmp_path / "broken"
    broken.write_text("#!/bin/sh\nexit 1\n")
    broken.chmod(0o755)
    monkeypatch.setenv("LIBREOFFICE_PATH", str(broken))
    (tmp_path / "second").mkdir()
    with pytest.raises(OfficeExtractionError) as error:
        await convert_pptx_to_pdf(pptx(slide("x")), tmp_path / "second")
    assert error.value.code == "pptx_conversion_failed"


@pytest.mark.asyncio
@pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice가 설치되지 않았습니다.")
async def test_real_libreoffice_keeps_korean_slides(tmp_path):
    # LibreOffice로 실제 PPTX를 만든 뒤 같은 변환 경로로 PDF를 만든다.
    office = "urn:oasis:names:tc:opendocument:xmlns:office:1.0"
    texts = ("첫 슬라이드 한글 문장입니다", "둘째 슬라이드 내용", "숨긴 장")
    pages = "".join(
        f'<draw:page draw:name="s{n}"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="20cm" '
        f'svg:height="3cm"><draw:text-box><text:p>{text}</text:p></draw:text-box>'
        "</draw:frame></draw:page>"
        for n, text in enumerate(texts, 1)
    )
    (tmp_path / "deck.fodp").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?><office:document xmlns:office="{office}" '
        'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" '
        'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" '
        'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" '
        'office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.presentation">'
        f"<office:body><office:presentation>{pages}</office:presentation></office:body>"
        "</office:document>",
        encoding="utf-8",
    )
    made = tmp_path / "made"
    subprocess.run(
        [
            shutil.which("soffice"),
            "--headless",
            f"-env:UserInstallation={(tmp_path / 'profile').as_uri()}",
            "--convert-to",
            "pptx",
            "--outdir",
            str(made),
            str(tmp_path / "deck.fodp"),
        ],
        check=True,
        capture_output=True,
        timeout=120,
    )
    # 셋째 장을 PowerPoint 방식(<p:sld show="0">)으로 숨긴다.
    source = io.BytesIO()
    with (
        zipfile.ZipFile(made / "deck.pptx") as original,
        zipfile.ZipFile(source, "w", zipfile.ZIP_DEFLATED) as hidden_deck,
    ):
        for item in original.infolist():
            data = original.read(item.filename)
            if item.filename == "ppt/slides/slide3.xml":
                data = data.replace(b"<p:sld ", b'<p:sld show="0" ', 1)
            hidden_deck.writestr(item, data)
    source.seek(0)
    # "첫슬라이드한글문장입니다"(12) + "둘째슬라이드내용"(8) + 숨긴 "숨긴장"(3)
    assert pptx_slide_letters(source) == 23
    (tmp_path / "convert").mkdir()
    pdf = await convert_pptx_to_pdf(source, tmp_path / "convert")
    document = pdfium.PdfDocument(pdf)
    try:
        # 숨긴 슬라이드도 마지막 쪽으로 들어간다.
        assert len(document) == 3
        hidden = document[2].get_textpage()
        assert "숨긴 장" in hidden.get_text_range()
        hidden.close()
        page = document[0]
        text_page = page.get_textpage()
        assert "첫 슬라이드 한글 문장입니다" in text_page.get_text_range()
        text_page.close()
        page.close()
    finally:
        document.close()


@pytest.mark.asyncio
async def test_closing_pptx_units_cancels_inner_visual_tasks(tmp_path, monkeypatch):
    """PPTX 추출 반복자를 닫으면 내부 페이지 추출 작업도 즉시 취소되고 정리된다."""
    import asyncio

    monkeypatch.setenv("LIBREOFFICE_PATH", str(fake_soffice(tmp_path, 3)))
    cancelled = []

    async def runner(path):
        try:
            await asyncio.sleep(0 if path.stem == "page-1" else 10)
        except asyncio.CancelledError:
            cancelled.append(path.stem)
            raise
        return {"status": "completed", "text": "첫 장"}

    stream = extract_pptx_units(pptx(slide("a"), slide("b"), slide("c")), runner=runner)
    first = await anext(stream)
    await stream.aclose()
    assert first.text == "첫 장"
    assert sorted(cancelled) == ["page-2", "page-3"]
