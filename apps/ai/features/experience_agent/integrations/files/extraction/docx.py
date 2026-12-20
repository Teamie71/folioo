"""프로그램 설명: DOCX 이미지 판별과 파서·시각 추출 분기

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | DOCX 시각 요소 판별·본문 파서·LibreOffice PDF 변환 추출·글자 손실 차단, 변환 공용 모듈 분리·integrations/files 패키지로 이동, 추출기 닫힘 정리(aclosing), Strict OOXML·기호(w:sym) 판별, DOCX 규칙 버전 [FO-248] |
"""

import tempfile
import zipfile
from collections.abc import AsyncGenerator, Iterator
from contextlib import aclosing
from pathlib import Path
from typing import BinaryIO
from xml.etree import ElementTree

from features.experience_agent.integrations.files.extraction.office import (
    OfficeExtractionError,
    convert_office_to_pdf,
    letters,
)
from features.experience_agent.integrations.files.extraction.text import (
    TARGET_SEGMENT_CHARS,
    extract_text_units,
)
from features.experience_agent.integrations.files.extraction.visual import (
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import ExtractionUnit

DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
# DOCX 판별·파서 규칙이 바뀌면 올려 기존 추출 캐시를 재사용하지 않게 한다.
DOCX_RULES = "2"
_W_TRANSITIONAL = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_W_STRICT = "{http://purl.oclc.org/ooxml/wordprocessingml/main}"
_W_NAMESPACES = (_W_TRANSITIONAL, _W_STRICT)


def _w_tags(*names: str) -> frozenset[str]:
    return frozenset(f"{ns}{name}" for ns in _W_NAMESPACES for name in names)


_P_TAGS = _w_tags("p")
_T_TAGS = _w_tags("t")
_TAB_TAGS = _w_tags("tab")
_BREAK_TAGS = _w_tags("br", "cr")
_HYPHEN_TAGS = _w_tags("noBreakHyphen")
_TR_TAGS = _w_tags("tr")
_TC_TAGS = _w_tags("tc")
_TBL_TAGS = _w_tags("tbl")
_BODY = "word/document.xml"
# 본문 다음에 붙일 부분. 머리글·바닥글은 페이지마다 같은 내용이라 한 번만 넣는다.
_NOTE_PARTS = ("word/footnotes.xml", "word/endnotes.xml")
# 그림·도형·차트·수식·OLE처럼 파서가 글자만으로 옮길 수 없는 요소의 네임스페이스.
_VISUAL_NAMESPACES = (
    "{http://schemas.openxmlformats.org/drawingml/",
    "{http://purl.oclc.org/ooxml/drawingml/",
    "{urn:schemas-microsoft-com:vml}",
    "{urn:schemas-microsoft-com:office:office}",
    "{http://schemas.openxmlformats.org/officeDocument/2006/math}",
    "{http://purl.oclc.org/ooxml/officeDocument/math}",
)
# w:sym은 font·char 속성으로 표시 기호(체크 표시 등)를 정하므로 시각 추출 경로로 보낸다.
_VISUAL_TAGS = _w_tags("drawing", "pict", "object", "sym")
# 변경 추적에서 삭제·이동 전 위치로 표시된 글자는 현재 문서 내용이 아니고,
# 호환용 대체본(mc:Fallback)은 같은 글상자를 한 번 더 담는다.
_DELETED = _w_tags("del", "moveFrom") | {
    "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback",
}
_VISUAL_FOLDERS = ("word/media/", "word/embeddings/", "word/charts/", "word/diagrams/")


# 판별·파싱·변환 실패를 한 예외로 다룬다.
DocxExtractionError = OfficeExtractionError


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
                        elif tag in _P_TAGS:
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
            elif tag in _TR_TAGS:
                rows.append([])
            elif tag in _TC_TAGS:
                cells.append([])
            continue
        if tag in _DELETED:
            deleted -= 1
        elif deleted:
            pass
        elif tag in _T_TAGS:
            texts.append(element.text or "")
        elif tag in _TAB_TAGS:
            texts.append("\t")
        elif tag in _BREAK_TAGS:
            texts.append("\n")
        elif tag in _HYPHEN_TAGS:
            texts.append("-")
        if tag in _P_TAGS:
            paragraph = "".join(texts)
            texts.clear()
            if cells:
                cells[-1].append(paragraph)
            else:
                yield paragraph
        elif tag in _TC_TAGS:
            text = " ".join(p for p in cells.pop() if p)
            if rows:
                rows[-1].append(text)
        elif tag in _TR_TAGS:
            row = " | ".join(rows.pop())
            # 칸 안의 표는 바깥 칸의 내용으로 합친다.
            if cells:
                cells[-1].append(row)
            else:
                yield row
        if tag in _P_TAGS or tag in _TBL_TAGS:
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


def _docx_letters(source: BinaryIO) -> int:
    return sum(letters(u.text) for u in extract_docx_text_units(source))


async def convert_docx_to_pdf(
    source: BinaryIO, directory: Path, *, timeout_seconds: float = 120
) -> Path:
    """DOCX를 PDF로 바꾸고 본문 글자가 사라진 변환본은 거절한다."""
    return await convert_office_to_pdf(
        source,
        directory,
        kind="docx",
        expected_letters=_docx_letters,
        timeout_seconds=timeout_seconds,
    )


async def extract_docx_visual_units(
    source: BinaryIO,
    *,
    runner: PageRunner | None = None,
    existing_units: dict[int, ExtractionUnit] | None = None,
    timeout_seconds: float = 120,
) -> AsyncGenerator[ExtractionUnit, None]:
    """시각 요소가 있는 DOCX를 PDF로 바꿔 변환본 페이지 번호로 추출한다."""
    with tempfile.TemporaryDirectory(prefix="folioo-docx-") as directory:
        pdf = await convert_docx_to_pdf(source, Path(directory), timeout_seconds=timeout_seconds)
        with pdf.open("rb") as converted:
            async with aclosing(
                extract_visual_units(
                    converted,
                    content_type="application/pdf",
                    runner=runner,
                    existing_units=existing_units,
                    converted=True,
                )
            ) as units:
                async for unit in units:
                    yield unit
