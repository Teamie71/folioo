"""프로그램 설명: PDF·이미지 페이지 단위 시각 추출

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | PDF·이미지 페이지별 py-zerox 추출 [FO-248] |
| 2026.12.18 | 최진혁 | 이미지 페이지 이중 호출 제거와 단일 호출 검증, 변환본 페이지 위치, 페이지 동시 처리·integrations/files 패키지로 이동, 표·다단 읽기 순서를 허용하는 단어 단위 원문 대조, 숫자 개수 대조·글자 위치로 나눈 표 칸 순서 대조로 표 값 바뀜·한 글자 숫자 누락 차단, 숫자와 단위 사이 공백 차이 허용 [FO-248] |
| 2026.12.19 | 최진혁 | 숫자 뒤 기호(%·‰·°) 누락 차단(표 구분자로 나뉜 기호·마크다운 역슬래시 허용), 숫자·단위 반복 항목의 출현 횟수 대조(한 칸 띄운 단위 포함), 검증 규칙 버전 [FO-248] |
"""

import asyncio
import difflib
import json
import logging
import os
import re
import shutil
import signal
import sys
import tempfile
import time
import unicodedata
from collections import Counter
from collections.abc import AsyncGenerator, Awaitable, Callable
from pathlib import Path
from typing import BinaryIO, Literal

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_raw
from PIL import Image, ImageOps

from features.experience_agent.storage.file_extraction import ExtractionUnit

logger = logging.getLogger(__name__)
# 결과 검증 규칙을 바꾸면 올려 이전 규칙으로 통과해 저장된 추출본을 다시 만든다.
VISUAL_RULES = "2"
_STAGES = {"startup", "imports", "access", "conversion", "model", "finalize"}
_WORKER = "features.experience_agent.integrations.files.extraction.visual_worker"
_IMAGE_FORMATS = {"image/png": "PNG", "image/jpeg": "JPEG"}
PageRunner = Callable[[Path], Awaitable[dict]]
# 실측(64쪽)에서 6장 동시 처리도 페이지당 시간이 거의 늘지 않았다. 제공자 한도를 고려해 4장으로 둔다.
DEFAULT_PAGE_CONCURRENCY = 4


class VisualExtractionError(ValueError):
    """문서 전체를 열 수 없을 때 원문을 제외한 오류를 반환한다."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


async def _run_page(path: Path, *, timeout_seconds: float = 120) -> dict:
    """작업 프로세스 그룹과 임시 파일을 제한 시간 안에 정리한다."""
    stage_path = path.with_suffix(".stage")
    usage_path = path.with_suffix(".usage")
    env = os.environ.copy()
    env["TMPDIR"] = str(path.parent)
    started = time.monotonic()
    process = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        _WORKER,
        str(path),
        str(stage_path),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
        start_new_session=True,
        env=env,
    )
    try:
        try:
            stdout, _ = await asyncio.wait_for(process.communicate(), timeout=timeout_seconds)
        except (TimeoutError, asyncio.CancelledError):
            # 자식이 파이프를 상속해도 그룹 전체를 종료해야 communicate가 끝난다.
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            await process.wait()
            if asyncio.current_task().cancelling():
                raise
            return {"status": "failed", "code": "visual_timeout"}
        if process.returncode != 0:
            return {"status": "failed", "code": "visual_worker_failed"}
        try:
            value = json.loads(stdout)
        except (ValueError, UnicodeDecodeError):
            return {"status": "failed", "code": "invalid_page_response"}
        return (
            value
            if isinstance(value, dict)
            else {"status": "failed", "code": "invalid_page_response"}
        )
    finally:
        ended = time.monotonic()
        try:
            lines = stage_path.read_text(encoding="utf-8").splitlines()
        except OSError:
            lines = []
        stages = [("startup", started)]
        for line in lines:
            try:
                name, timestamp = line.split()
                when = float(timestamp)
                if name in _STAGES and stages[-1][1] <= when <= ended:
                    stages.append((name, when))
            except (ValueError, OverflowError):
                continue
        for index, (name, start) in enumerate(stages):
            end = stages[index + 1][1] if index + 1 < len(stages) else ended
            logger.info("visual extraction stage=%s elapsed_seconds=%.2f", name, end - start)
        try:
            usage = json.loads(usage_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            usage = None
        if isinstance(usage, dict):
            logger.info(
                "visual model usage page=%s input_tokens=%s output_tokens=%s cost_usd=%s",
                path.stem.removeprefix("page-"),
                usage.get("input_tokens"),
                usage.get("output_tokens"),
                usage.get("cost_usd"),
            )
        else:
            logger.info("visual model usage page=%s unavailable", path.stem.removeprefix("page-"))
        stage_path.unlink(missing_ok=True)
        usage_path.unlink(missing_ok=True)


async def _run_with_retry(path: Path, run: PageRunner, *, max_attempts: int = 2) -> dict:
    """시간 초과만 최대 한 번 재시도하며 그 외 실패는 즉시 반환한다."""
    for attempt in range(1, max_attempts + 1):
        result = await run(path)
        if (
            not isinstance(result, dict)
            or result.get("code") != "visual_timeout"
            or result.get("status") != "failed"
        ):
            return result
        logger.info(
            "visual extraction timeout attempt=%d max_attempts=%d",
            attempt,
            max_attempts,
        )
        if attempt < max_attempts:
            await asyncio.sleep(0.25)
    return result


def _unit(
    number: int, location: Literal["original_page", "converted_page", "segment"], result: dict
) -> ExtractionUnit:
    """응답 누락·빈 문자열·잘못된 형식은 빈 페이지가 아닌 실패로 판정한다."""
    status, text = result.get("status"), result.get("text")
    if status == "completed" and isinstance(text, str) and text.strip() and "\x00" not in text:
        return ExtractionUnit(unit_no=number, location_type=location, status="completed", text=text)
    if status == "empty" and text == "":
        return ExtractionUnit(unit_no=number, location_type=location, status="empty")
    code = result.get("code") if status == "failed" else None
    # 외부 모델·라이브러리 오류 본문은 저장하지 않는다.
    allowed = {
        "visual_timeout",
        "visual_worker_failed",
        "visual_extraction_failed",
        "invalid_page_response",
        "empty_or_invalid_response",
        "visual_text_mismatch",
        "visual_generated_link",
    }
    return ExtractionUnit(
        unit_no=number,
        location_type=location,
        status="failed",
        error_code=code if isinstance(code, str) and code in allowed else "invalid_page_response",
    )


def _alnum_tokens(value: str) -> list[str]:
    """공백·구두점을 경계로 정규화된 문자·숫자 토큰 목록을 추출한다."""
    normalized = unicodedata.normalize("NFKC", value).casefold()
    tokens: list[str] = []
    current: list[str] = []
    for ch in normalized:
        if ch.isalnum():
            current.append(ch)
        elif current:
            tokens.append("".join(current))
            current.clear()
    if current:
        tokens.append("".join(current))
    return tokens


NativeCell = tuple[float, str]
"""원문 한 행의 칸: (가로 시작 위치, 글자). 위치를 모르면 칸 순번을 쓴다."""


def _native_rows(text_page) -> list[list[NativeCell]]:
    """내장 원문을 행·칸으로 나눈다. 같은 높이에서 글자 사이가 줄 높이보다 넓으면 다른 칸이다.

    pdfium은 표의 칸과 다단 문서의 두 단을 한 칸 공백으로 이어 한 줄로 돌려주므로,
    순서 대조 전에 글자 위치로 칸을 다시 나눈다.
    """
    rows: list[list[NativeCell]] = []
    cells: list[NativeCell] = []
    chars: list[str] = []
    cell_x = 0.0
    previous_right: float | None = None
    previous_height = 0.0

    def close_cell() -> None:
        if "".join(chars).strip():
            cells.append((cell_x, "".join(chars)))
        chars.clear()

    for index in range(text_page.count_chars()):
        char = text_page.get_text_range(index, 1)
        if char in "\r\n":
            close_cell()
            if cells:
                rows.append(cells.copy())
                cells.clear()
            previous_right = None
            continue
        left, bottom, right, top = text_page.get_charbox(index)
        if char.isspace() or right <= left:
            chars.append(char)
            continue
        # 마침표처럼 낮은 글자에서 칸이 나뉘지 않도록 앞뒤 글자 중 큰 높이를 기준으로 한다.
        if previous_right is not None and left - previous_right > max(
            top - bottom, previous_height, 1.0
        ):
            close_cell()
        if not chars or not "".join(chars).strip():
            cell_x = left
        chars.append(char)
        previous_right = right
        previous_height = top - bottom
    close_cell()
    if cells:
        rows.append(cells)
    return rows


def _text_rows(native_text: str) -> list[list[NativeCell]]:
    """위치 정보가 없을 때 줄을 행으로, 탭·두 칸 이상 공백을 칸 경계로 본다."""
    rows = []
    for line in native_text.splitlines():
        parts = [part for part in re.split(r"\t|\s{2,}", line) if part.strip()]
        if parts:
            rows.append([(float(index), part) for index, part in enumerate(parts)])
    return rows


_THOUSANDS = re.compile(r"(?<=\d),(?=\d{3}(?!\d))")
_DIGITS = re.compile(r"\d+")
# 숫자 뒤에 붙어 값의 뜻을 바꾸는 기호(30% / 30). 글자·숫자가 아니라 토큰 대조에서 빠진다.
# 숫자와 기호가 다른 칸이면 결과가 '30 | %'처럼 표 구분자로 나뉠 수 있고,
# 마크다운으로 답하면 '30\%'처럼 기호 앞에 역슬래시가 붙을 수 있어 함께 허용한다.
_DIGIT_SYMBOL = re.compile(r"(\d+)[\s|\\]*([%‰‱°])")
# 한 칸 안에서 숫자와 한 칸 띄운 단위(10 원)는 한 항목으로 센다. 다른 칸·줄과는 묶지 않는다.
_DIGIT_UNIT_SPACE = re.compile(r"(?<=\d) (?=[^\W\d_])")


def _digit_tokens_missing(native_text: str, output_text: str) -> bool:
    """원문 숫자가 결과에서 빠졌는지 개수로 확인한다. 숫자만 있는 줄(쪽 번호)은 생략을 허용한다.

    천 단위 쉼표 유무(1,000 / 1000)는 같은 숫자로 본다.
    """
    # 숫자와 단위 사이 공백(2025 년 / 2025년)은 달라도 되도록 연속한 숫자만 센다.
    output = Counter(
        _DIGITS.findall(unicodedata.normalize("NFKC", _THOUSANDS.sub("", output_text)))
    )
    expected: Counter = Counter()
    for line in unicodedata.normalize("NFKC", _THOUSANDS.sub("", native_text)).splitlines():
        tokens = _alnum_tokens(line)
        if tokens and not all(token.isdigit() for token in tokens):
            expected.update(_DIGITS.findall(line))
    return any(output[number] < count for number, count in expected.items())


def _digit_symbols_missing(native_text: str, output_text: str) -> bool:
    """원문의 '숫자+기호'(30%)가 결과에서 기호 없이 남았는지 개수로 확인한다.

    숫자와 기호 사이 공백 차이(30 %)와 천 단위 쉼표 유무는 같은 값으로 본다.
    """

    def pairs(value: str) -> Counter:
        normalized = unicodedata.normalize("NFKC", _THOUSANDS.sub("", value))
        return Counter(_DIGIT_SYMBOL.findall(normalized))

    return bool(pairs(native_text) - pairs(output_text))


def _occurrences(tokens: list[str], output: list[str]) -> list[int]:
    """토큰들을 이어 붙인 글자가 결과(토큰을 이어 붙인 글자)에서 끝나는 위치 목록.

    글자 간격이 넓은 원문(S a l e s)·줄 끝 하이픈 분리도 맞도록 이어 붙여 비교한다.
    숫자로 시작·끝나는 쪽은 토큰 경계에서 맞아야 해 10이 100의 일부로 통과하지 않는다.
    """
    joined = "".join(output)
    boundaries = {0}
    offset = 0
    for token in output:
        offset += len(token)
        boundaries.add(offset)
    needle = "".join(tokens)
    check_start, check_end = tokens[0][0].isdigit(), tokens[-1][-1].isdigit()
    found = []
    start = joined.find(needle)
    while start != -1:
        end = start + len(needle)
        if (not check_start or start in boundaries) and (not check_end or end in boundaries):
            found.append(end)
        start = joined.find(needle, start + 1)
    return found


def _digit_items_missing(rows: list[list[NativeCell]], output_text: str) -> bool:
    """'10원'·'10 원'처럼 숫자와 단위로 된 원문 항목이 결과에 원문 개수만큼 남았는지 확인한다.

    숫자 개수만 세면 같은 숫자가 다른 곳에 남은 경우(지출 10원 두 줄 → 한 줄과 숫자 10)를 놓친다.
    결과는 토큰을 이어 붙여 찾으므로 숫자와 단위 사이 공백 차이(10 원)는 같은 항목으로 본다.
    pdfium은 표 칸·두 단을 한 칸 공백으로 잇기 때문에 원문 줄이 아니라 위치로 나눈 칸 안에서만 묶는다.
    """
    output = _alnum_tokens(_THOUSANDS.sub("", output_text))
    items = Counter(
        token
        for row in rows
        for _, text in row
        for token in _alnum_tokens(
            _DIGIT_UNIT_SPACE.sub("", unicodedata.normalize("NFKC", _THOUSANDS.sub("", text)))
        )
        if any(c.isdigit() for c in token) and not token.isdigit()
    )
    return any(len(_occurrences([item], output)) < count for item, count in items.items())


def _rows_kept(rows: list[list[NativeCell]], output: list[str]) -> bool:
    """숫자가 있는 행은 칸 글자가 결과에 그대로 있고, 칸 다음에 같은 행 다음 칸(행 단위 읽기)
    또는 아래 행의 같은 열 칸(열·단 단위 읽기)이 이어져야 한다. 아래 칸이 없으면 열의 끝이다.
    """
    joined = "".join(output)
    for row_index, row in enumerate(rows):
        cells = [(x, _alnum_tokens(text)) for x, text in row]
        cells = [(x, tokens) for x, tokens in cells if tokens]
        row_tokens = [token for _, tokens in cells for token in tokens]
        # 숫자가 없는 행과 숫자만 있는 행(쪽 번호)은 비교하지 않는다.
        if not any(c.isdigit() for token in row_tokens for c in token) or all(
            token.isdigit() for token in row_tokens
        ):
            continue
        for x, tokens in cells:
            if not _occurrences(tokens, output):
                return False
        for (x, tokens), (_, next_tokens) in zip(cells, cells[1:], strict=False):
            if _occurrences(tokens + next_tokens, output):
                continue
            below = next(
                (
                    _alnum_tokens(text)
                    for lower in rows[row_index + 1 :]
                    for lower_x, text in lower
                    if abs(lower_x - x) <= 3 and _alnum_tokens(text)
                ),
                None,
            )
            if below is None:
                continue
            if not any(
                joined.startswith("".join(below), end) for end in _occurrences(tokens, output)
            ):
                return False
    return True


def _verify_visual_result(
    result: dict, native_text: str, native_rows: list[list[NativeCell]] | None = None
) -> dict:
    """내장 텍스트 누락·추가와 출처를 확인할 수 없는 이미지 링크를 실패로 분류한다."""
    if result.get("status") not in {"completed", "empty"}:
        return result
    text = result.get("text")
    if not isinstance(text, str):
        return result
    if re.search(r"!\[[^\]]*\]\s*(?:\(|\[)", text):
        return {"status": "failed", "code": "visual_generated_link"}

    def normalize(value: str) -> str:
        return "".join(c for c in unicodedata.normalize("NFKC", value).casefold() if c.isalnum())

    original = normalize(native_text)
    if not original:
        logger.info("visual extraction verification=unavailable")
        return result
    # 생성된 주소는 내장 텍스트에 동일한 주소가 있는 경우에만 허용한다.
    for url in re.findall(r"https?://[^\s<>\])]+", text, re.IGNORECASE):
        if url not in native_text:
            return {"status": "failed", "code": "visual_generated_link"}
    output = normalize(text)
    # 표·다단 문서는 PDF 내부 순서와 읽기 순서가 다를 수 있어 토큰 단위로 누락·추가를 대조한다.
    orig_tokens = Counter(_alnum_tokens(native_text))
    out_tokens = Counter(_alnum_tokens(text))
    missing_tokens = orig_tokens - out_tokens
    extra_tokens = out_tokens - orig_tokens
    if any(len(token) >= 2 and token not in output for token in missing_tokens) or any(
        token not in original for token in extra_tokens
    ):
        logger.info("visual extraction verification=mismatch")
        return {"status": "failed", "code": "visual_text_mismatch"}
    # 토큰 개수 대조는 순서를 보지 않아 표 값이 서로 바뀌거나 이미 있는 숫자가 빠져도 통과한다.
    # 숫자 개수와 숫자가 있는 행의 칸 순서를 따로 확인한다.
    output_tokens = _alnum_tokens(text)
    rows = native_rows if native_rows is not None else _text_rows(native_text)
    if (
        _digit_tokens_missing(native_text, text)
        or _digit_symbols_missing(native_text, text)
        or _digit_items_missing(rows, text)
        or not _rows_kept(rows, output_tokens)
    ):
        logger.info("visual extraction verification=row_order_mismatch")
        return {"status": "failed", "code": "visual_text_mismatch"}
    logger.info("visual extraction verification=native_text_matched")
    return result


def _native_correction(result: dict, native_text: str, *, text_only: bool) -> dict:
    """이미지가 없는 페이지에서 거의 일치한 결과만 내장 원문으로 보정한다."""
    if not text_only or result.get("status") != "completed":
        return result
    text = result.get("text")
    if (
        not isinstance(text, str)
        or not native_text.strip()
        or "\x00" in native_text
        or "\ufffd" in native_text
    ):
        return result
    if any(unicodedata.category(c).startswith("C") and c not in "\r\n\t" for c in native_text):
        return result
    # 이미지 링크 등 모델이 지어낸 출처는 원문 보정으로 감추지 않는다.
    if re.search(r"!\[[^\]]*\]\s*(?:\(|\[)", text):
        return result
    if any(url not in native_text for url in re.findall(r"https?://[^\s<>\])]+", text, re.I)):
        return result

    def normalize(value: str) -> str:
        return "".join(c for c in unicodedata.normalize("NFKC", value).casefold() if c.isalnum())

    original, output = normalize(native_text), normalize(text)
    if not original or not output or max(len(original), len(output)) > 10000:
        return result
    if difflib.SequenceMatcher(None, original, output, autojunk=False).ratio() < 0.98:
        return result
    logger.info("visual extraction source=pdf_embedded_text")
    return {"status": "completed", "text": native_text}


def _text_only_page(page) -> bool:
    """이미지·비표시 텍스트가 있는 페이지는 내장 원문 보정에서 제외한다."""
    try:
        for obj in page.get_objects(max_depth=30):
            if obj.type in (pdfium_raw.FPDF_PAGEOBJ_IMAGE, pdfium_raw.FPDF_PAGEOBJ_UNKNOWN):
                return False
            if obj.type == pdfium_raw.FPDF_PAGEOBJ_TEXT:
                mode = pdfium_raw.FPDFTextObj_GetTextRenderMode(obj.raw)
                if mode not in (0, 1, 2):
                    return False
        return True
    except Exception:
        return False


async def extract_visual_units(
    source: BinaryIO,
    *,
    content_type: str,
    runner: PageRunner | None = None,
    existing_units: dict[int, ExtractionUnit] | None = None,
    converted: bool = False,
    concurrency: int = DEFAULT_PAGE_CONCURRENCY,
) -> AsyncGenerator[ExtractionUnit, None]:
    """원본 PDF는 페이지별, PNG·JPEG는 한 구간, 변환한 PDF는 변환본 페이지로 반환한다.

    페이지는 동시에 처리하되 결과는 항상 페이지 순서대로 반환한다.
    """
    if concurrency < 1:
        raise ValueError("동시 처리 수는 1 이상이어야 합니다.")
    mime = content_type.split(";", 1)[0].strip().lower()
    if mime not in ("application/pdf", *_IMAGE_FORMATS):
        raise VisualExtractionError("unsupported_content_type")
    if converted and mime != "application/pdf":
        raise ValueError("변환본 페이지는 PDF에만 사용합니다.")
    run = runner or _run_page
    with tempfile.TemporaryDirectory(prefix="folioo-visual-") as directory:
        root = Path(directory)
        document_path = root / "input.pdf"
        try:
            if mime == "application/pdf":
                with document_path.open("wb") as dest:
                    shutil.copyfileobj(source, dest, length=1024 * 1024)
            else:
                with Image.open(source) as image:
                    if image.format != _IMAGE_FORMATS[mime] or getattr(image, "n_frames", 1) != 1:
                        raise VisualExtractionError("invalid_image")
                    image = ImageOps.exif_transpose(image)
                    if image.mode in ("RGBA", "LA") or "transparency" in image.info:
                        rgba = image.convert("RGBA")
                        background = Image.new("RGB", rgba.size, "white")
                        background.paste(rgba, mask=rgba.getchannel("A"))
                        image = background
                    else:
                        image = image.convert("RGB")
                    image.save(document_path, "PDF")
            document = pdfium.PdfDocument(document_path)
        except VisualExtractionError:
            raise
        except Exception:
            raise VisualExtractionError("invalid_document") from None
        try:
            count = len(document)
            if count < 1:
                raise VisualExtractionError("empty_document")
            location = (
                "converted_page"
                if converted
                else ("original_page" if mime == "application/pdf" else "segment")
            )

            async def page_unit(index: int) -> ExtractionUnit:
                page_path = root / f"page-{index + 1}.pdf"
                try:
                    with pdfium.PdfDocument.new() as page_pdf:
                        page_pdf.import_pages(document, pages=[index])
                        page_pdf.save(page_path)
                    result = await _run_with_retry(page_path, run)
                    if not isinstance(result, dict):
                        result = {"status": "failed", "code": "invalid_page_response"}
                    native_text = ""
                    native_rows: list[list[NativeCell]] | None = None
                    text_only = False
                    if mime == "application/pdf":
                        page = document[index]
                        try:
                            text_only = _text_only_page(page)
                            text_page = page.get_textpage()
                            try:
                                native_text = text_page.get_text_range()
                                native_rows = _native_rows(text_page) if text_only else None
                            finally:
                                text_page.close()
                        finally:
                            page.close()
                    result = _native_correction(result, native_text, text_only=text_only)
                    # 이미지가 있는 페이지의 내장 원문에는 그림에 가려 보이지 않는 글자가 있어
                    # 누락 검사를 하면 정상 결과도 실패한다(실측). 생성 링크만 확인한다.
                    result = _verify_visual_result(
                        result, native_text if text_only else "", native_rows
                    )
                except asyncio.CancelledError:
                    raise
                except Exception:
                    result = {"status": "failed", "code": "visual_extraction_failed"}
                finally:
                    page_path.unlink(missing_ok=True)
                return _unit(index + 1, location, result)

            remaining = iter(
                i for i in range(count) if not (existing_units and i + 1 in existing_units)
            )
            pending: dict[int, asyncio.Task[ExtractionUnit]] = {}

            def schedule() -> None:
                while len(pending) < concurrency:
                    index = next(remaining, None)
                    if index is None:
                        return
                    pending[index] = asyncio.create_task(page_unit(index))

            try:
                for index in range(count):
                    if existing_units and index + 1 in existing_units:
                        yield existing_units[index + 1]
                        continue
                    schedule()
                    unit = await pending.pop(index)
                    # 호출자가 저장하는 동안 다음 페이지를 미리 처리한다.
                    schedule()
                    yield unit
            finally:
                # 취소·중단 시 진행 중 페이지의 작업 프로세스를 정리한다.
                for task in pending.values():
                    task.cancel()
                await asyncio.gather(*pending.values(), return_exceptions=True)
        finally:
            document.close()
