"""프로그램 설명: PPTX 슬라이드 시각 추출

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | LibreOffice PDF 변환 후 슬라이드별 시각 추출·글자 손실 차단 [FO-248] |
"""

import re
import tempfile
import zipfile
from collections.abc import AsyncIterator
from pathlib import Path
from typing import BinaryIO
from xml.etree import ElementTree

from features.experience_agent.integrations.office_conversion import (
    OfficeExtractionError,
    convert_office_to_pdf,
    letters,
)
from features.experience_agent.integrations.visual_extraction import (
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import ExtractionUnit

PPTX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
_SLIDE = re.compile(r"ppt/slides/slide\d+\.xml")
_A_TEXT = "{http://schemas.openxmlformats.org/drawingml/2006/main}t"


def pptx_slide_letters(source: BinaryIO) -> int:
    """변환본과 비교할 슬라이드 글자 수. 숨긴 슬라이드와 발표자 노트는 PDF에 없어 뺀다."""
    total = 0
    source.seek(0)
    try:
        with zipfile.ZipFile(source) as archive:
            for name in archive.namelist():
                if not _SLIDE.fullmatch(name):
                    continue
                with archive.open(name) as stream:
                    count = 0
                    root = None
                    for event, element in ElementTree.iterparse(stream, events=("start", "end")):
                        if event == "start":
                            # 루트 <p:sld show="0">만 숨긴 슬라이드다. 하위 요소 속성은 보지 않는다.
                            if root is None:
                                root = element
                                if element.get("show") == "0":
                                    break
                        elif element.tag == _A_TEXT:
                            count += letters(element.text or "")
                            element.clear()
                    else:
                        total += count
    except Exception:
        raise OfficeExtractionError("invalid_pptx") from None
    finally:
        source.seek(0)
    return total


async def convert_pptx_to_pdf(
    source: BinaryIO, directory: Path, *, timeout_seconds: float = 120
) -> Path:
    """PPTX를 슬라이드 한 장당 한 쪽인 PDF로 바꾸고 글자가 사라진 변환본은 거절한다."""
    return await convert_office_to_pdf(
        source,
        directory,
        kind="pptx",
        expected_letters=pptx_slide_letters,
        timeout_seconds=timeout_seconds,
    )


async def extract_pptx_units(
    source: BinaryIO,
    *,
    runner: PageRunner | None = None,
    existing_units: dict[int, ExtractionUnit] | None = None,
    timeout_seconds: float = 120,
) -> AsyncIterator[ExtractionUnit]:
    """슬라이드는 배치·도형이 내용이라 파서 없이 항상 변환본 페이지로 시각 추출한다."""
    with tempfile.TemporaryDirectory(prefix="folioo-pptx-") as directory:
        pdf = await convert_pptx_to_pdf(source, Path(directory), timeout_seconds=timeout_seconds)
        with pdf.open("rb") as converted:
            async for unit in extract_visual_units(
                converted,
                content_type="application/pdf",
                runner=runner,
                existing_units=existing_units,
                converted=True,
            ):
                yield unit
