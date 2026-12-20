"""프로그램 설명: PPTX 슬라이드 시각 추출

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | LibreOffice PDF 변환 후 슬라이드별 시각 추출·글자 손실 차단·숨긴 슬라이드·발표자 노트도 슬라이드 글로 포함(깨진 노트는 건너뜀)·발표 목록 기준 글자 검사·integrations/files 패키지로 이동, 루트 기준 관계 경로 정규화, 추출기 닫힘 정리(aclosing) [FO-248] |
"""

import posixpath
import re
import tempfile
import zipfile
from collections.abc import AsyncGenerator
from contextlib import aclosing
from pathlib import Path
from typing import BinaryIO
from xml.etree import ElementTree

from features.experience_agent.integrations.files.extraction.office import (
    OfficeExtractionError,
    convert_office_to_pdf,
    letters,
)
from features.experience_agent.integrations.files.extraction.visual import (
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import ExtractionUnit

PPTX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
# 숨긴 슬라이드도 일반 슬라이드처럼 변환본에 넣는다.
PPTX_PDF_FILTER = 'pdf:impress_pdf_Export:{"ExportHiddenSlides":{"type":"boolean","value":"true"}}'
# 추출 결과가 바뀌는 규칙을 고치면 올려서 저장된 추출본을 다시 만든다.
PPTX_RULES = "hidden-notes-2"
NOTES_HEADING = "발표자 노트"
_SLIDE = re.compile(r"ppt/slides/slide(\d+)\.xml")
_A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
_A_TEXT = f"{_A}t"
_P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
_R_ID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
_REL = "{http://schemas.openxmlformats.org/package/2006/relationships}Relationship"


def _normalize_target(folder: str, target: str) -> str:
    """관계 Target을 선행 슬래시 없는 ZIP 항목 이름으로 정규화한다."""
    if target.startswith("/"):
        return posixpath.normpath(target).lstrip("/")
    return posixpath.normpath(posixpath.join(folder, target)).lstrip("/")


def _relations(archive: zipfile.ZipFile, part: str) -> list[tuple[str, str, str]]:
    """part의 관계 목록 (Id, Type, 패키지 안 절대 경로)."""
    folder, name = posixpath.split(part)
    try:
        root = ElementTree.fromstring(archive.read(f"{folder}/_rels/{name}.rels"))
    except KeyError:
        return []
    return [
        (
            r.get("Id", ""),
            r.get("Type", ""),
            _normalize_target(folder, r.get("Target", "")),
        )
        for r in root.iter(_REL)
    ]


def _slide_order(archive: zipfile.ZipFile) -> list[str]:
    """발표 순서대로 슬라이드 경로. 변환본 N쪽이 N번째 슬라이드다. 목록이 없으면 파일 번호 순이다."""
    names = set(archive.namelist())
    try:
        targets = {rid: path for rid, _, path in _relations(archive, "ppt/presentation.xml")}
        root = ElementTree.fromstring(archive.read("ppt/presentation.xml"))
        order = [targets.get(e.get(_R_ID, "")) for e in root.iter(f"{_P}sldId")]
        if order and all(path in names for path in order):
            return order
    except (KeyError, ElementTree.ParseError):
        pass
    found = [(int(m.group(1)), n) for n in names if (m := _SLIDE.fullmatch(n))]
    return [n for _, n in sorted(found)]


def _notes_text(archive: zipfile.ZipFile, path: str) -> str:
    """노트 본문 자리(body)의 문단만 읽는다. 슬라이드 그림·번호 자리는 뺀다."""
    paragraphs = []
    for shape in ElementTree.fromstring(archive.read(path)).iter(f"{_P}sp"):
        placeholder = shape.find(f"{_P}nvSpPr/{_P}nvPr/{_P}ph")
        if placeholder is None or placeholder.get("type") != "body":
            continue
        for paragraph in shape.iter(f"{_A}p"):
            text = "".join(t.text or "" for t in paragraph.iter(_A_TEXT)).strip()
            if text:
                paragraphs.append(text)
    return "\n".join(paragraphs)


def _slide_notes(archive: zipfile.ZipFile, slide_path: str, names: set[str]) -> str:
    """한 슬라이드의 노트. 노트가 깨졌으면 슬라이드 추출을 막지 않도록 빈 값으로 둔다."""
    try:
        for _, kind, target in _relations(archive, slide_path):
            if kind.endswith("/notesSlide") and target in names:
                return _notes_text(archive, target)
    except Exception:
        return ""
    return ""


def pptx_slide_notes(source: BinaryIO) -> dict[int, str]:
    """발표 순서 번호(1부터)별 발표자 노트. 노트가 없거나 깨진 슬라이드는 빠진다."""
    source.seek(0)
    try:
        with zipfile.ZipFile(source) as archive:
            names = set(archive.namelist())
            notes = {}
            for number, slide_path in enumerate(_slide_order(archive), 1):
                if text := _slide_notes(archive, slide_path, names):
                    notes[number] = text
            return notes
    except Exception:
        raise OfficeExtractionError("invalid_pptx") from None
    finally:
        source.seek(0)


def _with_notes(unit: ExtractionUnit, notes: str | None) -> ExtractionUnit:
    """슬라이드 글 뒤에 그 슬라이드의 발표자 노트를 이어 붙인다. 실패한 쪽은 그대로 둔다."""
    if not notes or unit.status == "failed":
        return unit
    text = f"{unit.text}\n\n" if unit.status == "completed" and unit.text else ""
    return unit.model_copy(
        update={"status": "completed", "text": f"{text}{NOTES_HEADING}\n{notes}"}
    )


def pptx_slide_letter_counts(source: BinaryIO) -> list[int]:
    """발표 순서별 슬라이드 글자 수 목록. 숨긴 슬라이드는 포함하고 발표자 노트는 뺀다."""
    counts: list[int] = []
    source.seek(0)
    try:
        with zipfile.ZipFile(source) as archive:
            for name in _slide_order(archive):
                slide_total = 0
                with archive.open(name) as stream:
                    for _, element in ElementTree.iterparse(stream):
                        if element.tag == _A_TEXT:
                            slide_total += letters(element.text or "")
                        element.clear()
                counts.append(slide_total)
    except Exception:
        raise OfficeExtractionError("invalid_pptx") from None
    finally:
        source.seek(0)
    return counts


def pptx_slide_letters(source: BinaryIO) -> int:
    """변환본과 비교할 슬라이드 글자 수. 숨긴 슬라이드는 포함하고 발표자 노트는 PDF에 없어 뺀다.

    발표 목록에 없는 슬라이드 파일은 변환되지 않으므로 세지 않는다.
    """
    return sum(pptx_slide_letter_counts(source))


async def convert_pptx_to_pdf(
    source: BinaryIO, directory: Path, *, timeout_seconds: float = 120
) -> Path:
    """PPTX를 숨긴 슬라이드까지 한 장당 한 쪽인 PDF로 바꾸고 글자가 사라진 변환본은 거절한다."""
    return await convert_office_to_pdf(
        source,
        directory,
        kind="pptx",
        expected_letters=pptx_slide_letters,
        expected_page_letters=pptx_slide_letter_counts,
        timeout_seconds=timeout_seconds,
        pdf_filter=PPTX_PDF_FILTER,
    )


async def extract_pptx_units(
    source: BinaryIO,
    *,
    runner: PageRunner | None = None,
    existing_units: dict[int, ExtractionUnit] | None = None,
    timeout_seconds: float = 120,
) -> AsyncGenerator[ExtractionUnit, None]:
    """슬라이드는 시각 추출하고, 발표자 노트는 원문 그대로 그 슬라이드 글 뒤에 붙인다."""
    notes = pptx_slide_notes(source)
    with tempfile.TemporaryDirectory(prefix="folioo-pptx-") as directory:
        pdf = await convert_pptx_to_pdf(source, Path(directory), timeout_seconds=timeout_seconds)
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
                    # 저장본에서 이어 쓴 쪽에는 이미 노트가 붙어 있다.
                    if existing_units and existing_units.get(unit.unit_no) is unit:
                        yield unit
                    else:
                        yield _with_notes(unit, notes.get(unit.unit_no))
