"""프로그램 설명: PPTX 슬라이드 시각 추출 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 슬라이드 글자 수·숨긴 슬라이드 제외·변환 실패 코드·실제 변환 한글 유지 검증 [FO-248] |
"""

import io
import shutil
import subprocess
import zipfile

import pypdfium2 as pdfium
import pytest

from features.experience_agent.integrations.office_conversion import OfficeExtractionError
from features.experience_agent.integrations.pptx_extraction import (
    convert_pptx_to_pdf,
    extract_pptx_units,
    pptx_slide_letters,
)

P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'


def slide(text, *, hidden=False):
    show = ' show="0"' if hidden else ""
    return (
        f"<p:sld {P} {A}{show}><p:cSld><p:spTree><p:sp><p:txBody>"
        f"<a:p><a:r><a:t>{text}</a:t></a:r></a:p>"
        "</p:txBody></p:sp></p:spTree></p:cSld></p:sld>"
    )


def pptx(*slides, notes=""):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        for n, body in enumerate(slides, 1):
            archive.writestr(f"ppt/slides/slide{n}.xml", body)
        if notes:
            archive.writestr("ppt/notesSlides/notesSlide1.xml", slide(notes))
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
    script += f'mkdir -p "$out" && cp {made} "$out/input.pdf"\n'
    path.write_text("#!/bin/sh\n" + script)
    path.chmod(0o755)
    return path


def test_slide_letters_skip_hidden_slides_and_notes():
    source = pptx(slide("보이는 슬라이드"), slide("숨긴 슬라이드 글자", hidden=True), notes="노트")
    assert pptx_slide_letters(source) == len("보이는슬라이드")
    assert source.tell() == 0
    # 하위 요소의 show 속성은 슬라이드 숨김이 아니다.
    nested = slide("보이는 글자").replace("<p:cSld>", '<p:cSld><p:extra show="0"/>')
    assert pptx_slide_letters(pptx(nested)) == len("보이는글자")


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
    units = [u async for u in extract_pptx_units(pptx(slide("a"), slide("b")), runner=runner)]
    assert [(u.unit_no, u.location_type, u.text) for u in units] == [
        (1, "converted_page", "page-1"),
        (2, "converted_page", "page-2"),
    ]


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
    pages = "".join(
        f'<draw:page draw:name="s{n}"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="20cm" '
        f'svg:height="3cm"><draw:text-box><text:p>{text}</text:p></draw:text-box>'
        "</draw:frame></draw:page>"
        for n, text in enumerate(("첫 슬라이드 한글 문장입니다", "둘째 슬라이드 내용"), 1)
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
    source = io.BytesIO((made / "deck.pptx").read_bytes())
    # "첫슬라이드한글문장입니다"(12) + "둘째슬라이드내용"(8)
    assert pptx_slide_letters(source) == 20
    (tmp_path / "convert").mkdir()
    pdf = await convert_pptx_to_pdf(source, tmp_path / "convert")
    document = pdfium.PdfDocument(pdf)
    try:
        assert len(document) == 2
        page = document[0]
        text_page = page.get_textpage()
        assert "첫 슬라이드 한글 문장입니다" in text_page.get_text_range()
        text_page.close()
        page.close()
    finally:
        document.close()
