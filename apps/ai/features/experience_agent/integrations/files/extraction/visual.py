"""프로그램 설명: PDF·이미지 페이지 단위 시각 추출

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | PDF·이미지 페이지별 py-zerox 추출 [FO-248] |
| 2026.12.18 | 최진혁 | 이미지 페이지 이중 호출 제거와 단일 호출 검증, 변환본 페이지 위치, 페이지 동시 처리·integrations/files 패키지로 이동, 표·다단 읽기 순서를 허용하는 단어 단위 원문 대조 [FO-248] |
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


def _verify_visual_result(result: dict, native_text: str) -> dict:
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
                    text_only = False
                    if mime == "application/pdf":
                        page = document[index]
                        try:
                            text_only = _text_only_page(page)
                            text_page = page.get_textpage()
                            try:
                                native_text = text_page.get_text_range()
                            finally:
                                text_page.close()
                        finally:
                            page.close()
                    result = _native_correction(result, native_text, text_only=text_only)
                    # 이미지가 있는 페이지의 내장 원문에는 그림에 가려 보이지 않는 글자가 있어
                    # 누락 검사를 하면 정상 결과도 실패한다(실측). 생성 링크만 확인한다.
                    result = _verify_visual_result(result, native_text if text_only else "")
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
