"""프로그램 설명: DOCX 이미지 판별과 파서·시각 추출 분기

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | DOCX 시각 요소 판별·본문 파서·LibreOffice PDF 변환 추출·글자 손실 차단 [FO-248] |
"""

import asyncio
import os
import shutil
import signal
import sys
import tempfile
import unicodedata
import zipfile
from collections.abc import AsyncIterator, Iterator
from pathlib import Path
from typing import BinaryIO
from xml.etree import ElementTree

import pypdfium2 as pdfium

from features.experience_agent.integrations.text_extraction import (
    TARGET_SEGMENT_CHARS,
    extract_text_units,
)
from features.experience_agent.integrations.visual_extraction import (
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import ExtractionUnit

DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_BODY = "word/document.xml"
# 본문 다음에 붙일 부분. 머리글·바닥글은 페이지마다 같은 내용이라 한 번만 넣는다.
_NOTE_PARTS = ("word/footnotes.xml", "word/endnotes.xml")
# 그림·도형·차트·수식·OLE처럼 파서가 글자만으로 옮길 수 없는 요소의 네임스페이스.
_VISUAL_NAMESPACES = (
    "{http://schemas.openxmlformats.org/drawingml/",
    "{urn:schemas-microsoft-com:vml}",
    "{urn:schemas-microsoft-com:office:office}",
    "{http://schemas.openxmlformats.org/officeDocument/2006/math}",
)
_VISUAL_TAGS = {f"{_W}drawing", f"{_W}pict", f"{_W}object"}
# 변경 추적에서 삭제·이동 전 위치로 표시된 글자는 현재 문서 내용이 아니고,
# 호환용 대체본(mc:Fallback)은 같은 글상자를 한 번 더 담는다.
_DELETED = {
    f"{_W}del",
    f"{_W}moveFrom",
    "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback",
}
# 변환본 글자가 파서 글자의 이 비율보다 적으면 글꼴 누락 등으로 내용이 사라진 것으로 본다.
_MIN_CONVERTED_RATIO = 0.5
_MIN_CHECKED_LETTERS = 20
# macOS의 headless LibreOffice는 내장 글꼴만 보므로 시스템 글꼴 경로를 알려준다(실측).
_MAC_FONTS = """<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>
<dir>/System/Library/Fonts</dir><dir>/Library/Fonts</dir><dir>{user_fonts}</dir>
<cachedir>{cache}</cachedir></fontconfig>"""
_VISUAL_FOLDERS = ("word/media/", "word/embeddings/", "word/charts/", "word/diagrams/")


class DocxExtractionError(ValueError):
    """원문을 노출하지 않고 DOCX 판별·변환 실패 원인을 전달한다."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


def _content_parts(names: list[str]) -> list[str]:
    """본문·각주·미주·머리글·바닥글 순서로 읽을 부분을 정한다."""
    extra = sorted(
        n
        for n in names
        if n.startswith(("word/header", "word/footer")) and n.endswith(".xml") and "/" not in n[5:]
    )
    return [_BODY, *(n for n in _NOTE_PARTS if n in names), *extra]


def docx_has_visuals(source: BinaryIO) -> bool:
    """시각 요소가 있으면 True. 판별할 수 없으면 '없음'으로 두지 않고 실패한다."""
    try:
        source.seek(0)
        with zipfile.ZipFile(source) as archive:
            names = archive.namelist()
            if _BODY not in names:
                raise DocxExtractionError("docx_image_detection_failed")
            if any(n.startswith(_VISUAL_FOLDERS) and not n.endswith("/") for n in names):
                return True
            for part in _content_parts(names):
                with archive.open(part) as stream:
                    for event, element in ElementTree.iterparse(stream, events=("start", "end")):
                        tag = element.tag
                        if event == "start":
                            if tag in _VISUAL_TAGS or tag.startswith(_VISUAL_NAMESPACES):
                                return True
                        elif tag == f"{_W}p":
                            element.clear()
            return False
    except DocxExtractionError:
        raise
    except Exception:
        raise DocxExtractionError("docx_image_detection_failed") from None
    finally:
        source.seek(0)


def _part_lines(stream: BinaryIO) -> Iterator[str]:
    """문단은 한 줄, 표는 행마다 한 줄(칸은 ' | ')로 문서 순서대로 반환한다."""
    texts: list[str] = []
    cells: list[list[str]] = []
    rows: list[list[str]] = []
    deleted = 0
    for event, element in ElementTree.iterparse(stream, events=("start", "end")):
        tag = element.tag
        if event == "start":
            if tag in _DELETED:
                deleted += 1
            elif tag == f"{_W}tr":
                rows.append([])
            elif tag == f"{_W}tc":
                cells.append([])
            continue
        if tag in _DELETED:
            deleted -= 1
        elif deleted:
            pass
        elif tag == f"{_W}t":
            texts.append(element.text or "")
        elif tag == f"{_W}tab":
            texts.append("\t")
        elif tag in (f"{_W}br", f"{_W}cr"):
            texts.append("\n")
        elif tag == f"{_W}noBreakHyphen":
            texts.append("-")
        if tag == f"{_W}p":
            paragraph = "".join(texts)
            texts.clear()
            if cells:
                cells[-1].append(paragraph)
            else:
                yield paragraph
        elif tag == f"{_W}tc":
            text = " ".join(p for p in cells.pop() if p)
            if rows:
                rows[-1].append(text)
        elif tag == f"{_W}tr":
            row = " | ".join(rows.pop())
            # 칸 안의 표는 바깥 칸의 내용으로 합친다.
            if cells:
                cells[-1].append(row)
            else:
                yield row
        if tag in (f"{_W}p", f"{_W}tbl"):
            element.clear()


def extract_docx_text_units(
    source: BinaryIO, *, target_chars: int = TARGET_SEGMENT_CHARS
) -> Iterator[ExtractionUnit]:
    """시각 요소가 없는 DOCX의 글자를 TXT와 같은 규칙으로 구간 분할한다."""
    with tempfile.TemporaryFile() as text:
        try:
            source.seek(0)
            with zipfile.ZipFile(source) as archive:
                names = archive.namelist()
                seen: set[str] = set()
                for part in _content_parts(names):
                    with archive.open(part) as stream:
                        if part == _BODY:
                            for line in _part_lines(stream):
                                text.write((line + "\n").encode("utf-8"))
                            continue
                        block = "\n".join(_part_lines(stream)).strip()
                    # 같은 머리글·바닥글이 여러 부분에 있으면 한 번만 넣는다.
                    if block and block not in seen:
                        seen.add(block)
                        text.write(("\n" + block + "\n").encode("utf-8"))
        except Exception:
            raise DocxExtractionError("invalid_docx") from None
        text.seek(0)
        yield from extract_text_units(text, content_type="text/plain", target_chars=target_chars)


def _soffice() -> str:
    path = os.environ.get("LIBREOFFICE_PATH") or shutil.which("soffice")
    if not path:
        raise DocxExtractionError("docx_converter_unavailable")
    return path


async def convert_docx_to_pdf(
    source: BinaryIO, directory: Path, *, timeout_seconds: float = 120
) -> Path:
    """격리한 LibreOffice 프로필로 PDF를 만들고 시간 초과 시 프로세스 그룹을 종료한다."""
    document = directory / "input.docx"
    output = directory / "converted"
    source.seek(0)
    with document.open("wb") as dest:
        shutil.copyfileobj(source, dest, length=1024 * 1024)
    env = os.environ.copy()
    if sys.platform == "darwin" and "FONTCONFIG_FILE" not in env:
        config = directory / "fonts.conf"
        cache = Path(tempfile.gettempdir()) / "folioo-fontconfig-cache"
        # HOME을 임시 폴더로 바꾸기 전에 사용자 글꼴 경로를 확정한다.
        user_fonts = Path.home() / "Library" / "Fonts"
        config.write_text(_MAC_FONTS.format(cache=cache, user_fonts=user_fonts), encoding="utf-8")
        env["FONTCONFIG_FILE"] = str(config)
    env["HOME"] = str(directory)
    env["TMPDIR"] = str(directory)
    process = await asyncio.create_subprocess_exec(
        _soffice(),
        "--headless",
        "--norestore",
        "--nolockcheck",
        "--nodefault",
        "--nologo",
        f"-env:UserInstallation={(directory / 'profile').as_uri()}",
        "--convert-to",
        "pdf",
        "--outdir",
        str(output),
        str(document),
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.DEVNULL,
        start_new_session=True,
        env=env,
    )
    try:
        await asyncio.wait_for(process.wait(), timeout=timeout_seconds)
    except (TimeoutError, asyncio.CancelledError):
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        await process.wait()
        if asyncio.current_task().cancelling():
            raise
        raise DocxExtractionError("docx_conversion_timeout") from None
    result = output / "input.pdf"
    if process.returncode != 0 or not result.is_file() or result.stat().st_size == 0:
        raise DocxExtractionError("docx_conversion_failed")
    _check_converted_text(source, result)
    return result


def _letters(text: str) -> int:
    return sum(1 for c in unicodedata.normalize("NFKC", text) if c.isalnum())


def _check_converted_text(source: BinaryIO, pdf: Path) -> None:
    """글꼴이 없어 글자가 빈칸으로 바뀐 변환본을 시각 모델에 넘기지 않는다."""
    try:
        expected = sum(_letters(u.text) for u in extract_docx_text_units(source))
    except Exception:
        # 파서로 셀 수 없는 문서는 비교 기준이 없어 변환 결과를 그대로 쓴다.
        return
    finally:
        source.seek(0)
    if expected < _MIN_CHECKED_LETTERS:
        return
    try:
        document = pdfium.PdfDocument(pdf)
        try:
            actual = 0
            for page in document:
                text_page = page.get_textpage()
                try:
                    actual += _letters(text_page.get_text_range())
                finally:
                    text_page.close()
                    page.close()
        finally:
            document.close()
    except Exception:
        raise DocxExtractionError("docx_conversion_failed") from None
    if actual < expected * _MIN_CONVERTED_RATIO:
        raise DocxExtractionError("docx_conversion_text_lost")


async def extract_docx_visual_units(
    source: BinaryIO,
    *,
    runner: PageRunner | None = None,
    existing_units: dict[int, ExtractionUnit] | None = None,
    timeout_seconds: float = 120,
) -> AsyncIterator[ExtractionUnit]:
    """시각 요소가 있는 DOCX를 PDF로 바꿔 변환본 페이지 번호로 추출한다."""
    with tempfile.TemporaryDirectory(prefix="folioo-docx-") as directory:
        pdf = await convert_docx_to_pdf(source, Path(directory), timeout_seconds=timeout_seconds)
        with pdf.open("rb") as converted:
            async for unit in extract_visual_units(
                converted,
                content_type="application/pdf",
                runner=runner,
                existing_units=existing_units,
                converted=True,
            ):
                yield unit
