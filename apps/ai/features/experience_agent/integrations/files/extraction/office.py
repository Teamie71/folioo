"""프로그램 설명: LibreOffice 오피스 문서 PDF 변환

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | DOCX·PPTX 공용 변환·시간 제한·글자 손실 차단·변환기 버전 조회·PDF 변환 옵션 지정·integrations/files 패키지로 이동, 변환기 실행 실패를 파일 단위 실패로 처리 [FO-248] |
"""

import asyncio
import contextlib
import os
import shutil
import signal
import sys
import tempfile
import unicodedata
from collections.abc import Callable
from pathlib import Path
from typing import BinaryIO

import pypdfium2 as pdfium

# 변환본 글자가 원본 글자의 이 비율보다 적으면 글꼴 누락 등으로 내용이 사라진 것으로 본다.
_MIN_CONVERTED_RATIO = 0.5
_MIN_CHECKED_LETTERS = 20
# macOS의 headless LibreOffice는 내장 글꼴만 보므로 시스템 글꼴 경로를 알려준다(실측).
_MAC_FONTS = """<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>
<dir>/System/Library/Fonts</dir><dir>/Library/Fonts</dir><dir>{user_fonts}</dir>
<cachedir>{cache}</cachedir></fontconfig>"""


class OfficeExtractionError(ValueError):
    """원문을 노출하지 않고 오피스 문서 판별·변환 실패 원인을 전달한다."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


def letters(text: str) -> int:
    """공백·기호를 제외한 글자 수."""
    return sum(1 for c in unicodedata.normalize("NFKC", text) if c.isalnum())


_converter_version: str | None = None


async def converter_version() -> str:
    """변환본 페이지 나뉨이 달라지는 변환기 버전을 추출 버전에 넣으려고 한 번만 조회한다."""
    global _converter_version
    if _converter_version is None:
        try:
            path = _soffice()
            process = await asyncio.create_subprocess_exec(
                path,
                "--headless",
                "--version",
                stdin=asyncio.subprocess.DEVNULL,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
                start_new_session=True,
            )
        except (OfficeExtractionError, OSError):
            return "unavailable"
        try:
            stdout, _ = await asyncio.wait_for(process.communicate(), timeout=30)
        except (TimeoutError, asyncio.CancelledError):
            with contextlib.suppress(ProcessLookupError):
                os.killpg(process.pid, signal.SIGKILL)
            await process.wait()
            if asyncio.current_task().cancelling():
                raise
            return "unknown"
        words = stdout.decode("utf-8", "replace").split()
        # 예: "LibreOffice 26.8.0.3 <commit>" → 26.8.0.3
        if process.returncode != 0 or len(words) < 2:
            return "unknown"
        _converter_version = words[1]
    return _converter_version


def _soffice(kind: str = "office") -> str:
    path = os.environ.get("LIBREOFFICE_PATH") or shutil.which("soffice")
    if not path:
        raise OfficeExtractionError(f"{kind}_converter_unavailable")
    return path


async def convert_office_to_pdf(
    source: BinaryIO,
    directory: Path,
    *,
    kind: str,
    expected_letters: Callable[[BinaryIO], int],
    expected_page_letters: Callable[[BinaryIO], list[int]] | None = None,
    timeout_seconds: float = 120,
    pdf_filter: str = "pdf",
) -> Path:
    """격리한 LibreOffice 프로필로 PDF를 만들고 시간 초과 시 프로세스 그룹을 종료한다.

    kind는 확장자이자 오류 코드 접두어(docx·pptx)다. pdf_filter는 --convert-to 값이다.
    """
    document = directory / f"input.{kind}"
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
    try:
        process = await asyncio.create_subprocess_exec(
            _soffice(kind),
            "--headless",
            "--norestore",
            "--nolockcheck",
            "--nodefault",
            "--nologo",
            f"-env:UserInstallation={(directory / 'profile').as_uri()}",
            "--convert-to",
            pdf_filter,
            "--outdir",
            str(output),
            str(document),
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
            start_new_session=True,
            env=env,
        )
    except OSError:
        raise OfficeExtractionError(f"{kind}_converter_unavailable") from None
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
        raise OfficeExtractionError(f"{kind}_conversion_timeout") from None
    result = output / "input.pdf"
    if process.returncode != 0 or not result.is_file() or result.stat().st_size == 0:
        raise OfficeExtractionError(f"{kind}_conversion_failed")
    _check_converted_text(
        source,
        result,
        kind=kind,
        expected_letters=expected_letters,
        expected_page_letters=expected_page_letters,
    )
    return result


def _check_converted_text(
    source: BinaryIO,
    pdf: Path,
    *,
    kind: str,
    expected_letters: Callable[[BinaryIO], int],
    expected_page_letters: Callable[[BinaryIO], list[int]] | None = None,
) -> None:
    """글꼴이 없어 글자가 빈칸으로 바뀐 변환본을 시각 모델에 넘기지 않는다."""
    expected_pages: list[int] | None = None
    try:
        source.seek(0)
        if expected_page_letters is not None:
            expected_pages = expected_page_letters(source)
            expected = sum(expected_pages)
        else:
            expected = expected_letters(source)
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
            actual_pages: list[int] = []
            for page in document:
                text_page = page.get_textpage()
                try:
                    actual_pages.append(letters(text_page.get_text_range()))
                finally:
                    text_page.close()
                    page.close()
        finally:
            document.close()
    except Exception:
        raise OfficeExtractionError(f"{kind}_conversion_failed") from None
    if expected_pages is not None:
        for index, page_expected in enumerate(expected_pages):
            if page_expected < _MIN_CHECKED_LETTERS:
                continue
            page_actual = actual_pages[index] if index < len(actual_pages) else 0
            if page_actual < page_expected * _MIN_CONVERTED_RATIO:
                raise OfficeExtractionError(f"{kind}_conversion_text_lost")
    if sum(actual_pages) < expected * _MIN_CONVERTED_RATIO:
        raise OfficeExtractionError(f"{kind}_conversion_text_lost")
