"""프로그램 설명: 첨부파일 추출 준비 흐름 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 재사용·권한·형식 분기(PPTX 포함)·재시도 한도·동시 요청·삭제 재확인 검증, 다운로드 오류 재시도 여부·부분 결과 보존·실패 기록 실패·실행권 상실 검증 [FO-248] |
| 2026.12.19 | 최진혁 | 시각 결과 검증 규칙 버전 변경 시 추출 버전 변경 검증 [FO-248] |
"""

import asyncio
import io
import shlex
import zipfile
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pypdfium2 as pdfium
import pytest
import pytest_asyncio

from features.experience_agent.integrations.files.attachments import (
    FailedAttachment,
    ResolveAttachmentsResult,
    ResolvedAttachment,
)
from features.experience_agent.integrations.files.catalog import ActivityFile, FileAccessError
from features.experience_agent.integrations.files.download import AttachmentDownloadError
from features.experience_agent.integrations.files.extraction.docx import DOCX_CONTENT_TYPE
from features.experience_agent.integrations.files.extraction.pptx import PPTX_CONTENT_TYPE
from features.experience_agent.integrations.files.flow import (
    FileExtractionFlow,
    FileSourceError,
)
from features.experience_agent.storage.file_extraction import FileExtractionRepository


class FakeCatalog:
    """fail_from번째 확인부터 error를 낸다."""

    def __init__(self, file):
        self.file = file
        self.error = None
        self.fail_from = 1
        self.calls = 0

    async def get_readable_file(self, **kwargs):
        self.calls += 1
        if self.error and self.calls >= self.fail_from:
            raise self.error
        return self.file


class FakeResolver:
    def __init__(self, item):
        self.item = item
        self.calls = 0

    async def resolve(self, *, user_id, request_id):
        self.calls += 1
        return ResolveAttachmentsResult(files=(self.item,))


class FakeDownloader:
    def __init__(self, data):
        self.data = data
        self.calls = 0

    @asynccontextmanager
    async def download(self, *, user_id, request_id, attachment):
        self.calls += 1
        yield attachment, io.BytesIO(self.data)


def pdf_bytes(count):
    with pdfium.PdfDocument.new() as pdf:
        for _ in range(count):
            pdf.new_page(30, 30).close()
        out = io.BytesIO()
        pdf.save(out)
        return out.getvalue()


def docx_bytes(body):
    out = io.BytesIO()
    w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr(
            "word/document.xml", f"<w:document {w}><w:body>{body}</w:body></w:document>"
        )
    return out.getvalue()


@pytest_asyncio.fixture
async def setup(clean_db, user_id):
    attachment_id, request_id = uuid4(), uuid4()
    await clean_db.execute("INSERT INTO attachment(id) VALUES($1)", attachment_id)
    uid = int(user_id)

    def make(content_type, data, *, runner=None, resolved=None):
        file = ActivityFile(
            attachment_id=attachment_id,
            request_id=request_id,
            activity_id=200,
            filename="자료",
            content_type=content_type,
            size_bytes=len(data),
            position=0,
            attached_at=datetime.now(UTC),
            status="READY",
            generation=7,
            expires_at=None,
            readable=True,
        )
        item = resolved or ResolvedAttachment(
            attachment_id=attachment_id,
            status="ok",
            download_url="https://storage.googleapis.com/bucket/object",
            url_expires_at=datetime.now(UTC) + timedelta(minutes=5),
            filename="자료",
            content_type=content_type,
            size_bytes=len(data),
        )
        catalog, resolver, downloader = FakeCatalog(file), FakeResolver(item), FakeDownloader(data)
        flow = FileExtractionFlow(
            catalog=catalog,
            repository=FileExtractionRepository(clean_db, lease_seconds=30),
            resolver=resolver,
            downloader=downloader,
            runner=runner,
        )
        return flow, catalog, downloader

    async def call(flow):
        return await flow.ensure_file_extracted(
            user_id=uid, activity_id=200, attachment_id=attachment_id, request_id=request_id
        )

    try:
        yield make, call, clean_db, attachment_id
    finally:
        await clean_db.execute(
            "DELETE FROM ai_file_extraction WHERE attachment_id=$1", attachment_id
        )
        await clean_db.execute("DELETE FROM attachment WHERE id=$1", attachment_id)


@pytest.mark.asyncio
async def test_text_is_extracted_once_then_reused_without_download(setup):
    make, call, db, _ = setup
    flow, _, downloader = make("text/markdown", "# 제목\n본문입니다.".encode())
    first = await call(flow)
    assert (first.status, first.extractor, first.unit_count, first.reused) == (
        "completed",
        "parser",
        1,
        False,
    )
    second = await call(flow)
    assert second.reused and second.extraction_id == first.extraction_id
    assert downloader.calls == 1
    text = await db.fetchval(
        "SELECT text FROM ai_file_extraction_unit WHERE extraction_id=$1", first.extraction_id
    )
    assert text == "# 제목\n본문입니다."


@pytest.mark.asyncio
async def test_access_error_and_unsupported_type_stop_before_download(setup):
    make, call, _, _ = setup
    flow, catalog, downloader = make("text/plain", b"x")
    catalog.error = FileAccessError("file_deleted")
    with pytest.raises(FileAccessError):
        await call(flow)
    flow, _, downloader2 = make("application/zip", b"x")
    result = await call(flow)
    assert (result.status, result.error_code) == ("failed", "unsupported_file_type")
    assert downloader.calls == downloader2.calls == 0


@pytest.mark.asyncio
async def test_partial_visual_retries_once_then_reuses_failure(setup):
    make, call, _, _ = setup
    calls = []

    async def runner(path):
        calls.append(path.name)
        if path.name == "page-2.pdf":
            return {"status": "failed", "code": "visual_worker_failed"}
        return {"status": "completed", "text": "읽음"}

    flow, _, downloader = make("application/pdf", pdf_bytes(2), runner=runner)
    first = await call(flow)
    assert first.status == "partial"
    assert [(u.unit_no, u.error_code) for u in first.failed_units] == [(2, "visual_worker_failed")]
    second = await call(flow)
    assert second.status == "partial" and not second.reused
    # 재시도에서는 실패한 2쪽만 다시 읽는다.
    assert calls == ["page-1.pdf", "page-2.pdf", "page-2.pdf"]
    third = await call(flow)
    assert third.status == "partial" and third.reused
    assert downloader.calls == 2 and len(calls) == 3


@pytest.mark.asyncio
async def test_concurrent_request_gets_in_progress(setup):
    make, call, _, _ = setup
    started = asyncio.Event()

    async def runner(path):
        started.set()
        await asyncio.sleep(0.5)
        return {"status": "completed", "text": "읽음"}

    flow, _, _ = make("application/pdf", pdf_bytes(1), runner=runner)
    first = asyncio.create_task(call(flow))
    await started.wait()
    second = await call(flow)
    assert second.status == "in_progress"
    assert (await first).status == "completed"


@pytest.mark.asyncio
async def test_docx_detection_failure_is_not_stored_and_text_docx_uses_parser(setup):
    make, call, db, attachment_id = setup
    flow, _, _ = make(DOCX_CONTENT_TYPE, b"not a docx")
    result = await call(flow)
    assert (result.status, result.error_code) == ("failed", "docx_image_detection_failed")
    assert (
        await db.fetchval(
            "SELECT count(*) FROM ai_file_extraction WHERE attachment_id=$1", attachment_id
        )
        == 0
    )
    body = "<w:p><w:r><w:t>문서 본문</w:t></w:r></w:p>"
    flow, _, _ = make(DOCX_CONTENT_TYPE, docx_bytes(body))
    result = await call(flow)
    assert (result.status, result.extractor) == ("completed", "parser")


@pytest.mark.asyncio
async def test_invalid_text_records_code_and_stops_after_retry(setup):
    make, call, _, _ = setup
    flow, _, downloader = make("text/plain", b"\xff\xfe broken")
    results = [await call(flow) for _ in range(3)]
    assert [(r.status, r.error_code) for r in results] == [("failed", "invalid_utf8")] * 3
    assert [r.reused for r in results] == [False, False, True]
    assert downloader.calls == 2


@pytest.mark.asyncio
async def test_file_deleted_during_extraction_is_not_returned(setup):
    make, call, _, _ = setup
    flow, catalog, downloader = make("text/plain", "본문".encode())
    # 처음 확인은 통과하고 추출 뒤 다시 확인할 때 삭제된 상태다.
    catalog.error, catalog.fail_from = FileAccessError("file_deleted"), 2
    with pytest.raises(FileAccessError):
        await call(flow)
    assert downloader.calls == 1


@pytest.mark.asyncio
async def test_failed_source_is_reported_without_extraction(setup):
    make, call, _, attachment_id = setup
    failed = FailedAttachment(
        attachment_id=attachment_id,
        status="error",
        code="ATTACHMENT_DELETED",
        message="삭제됨",
        recovery="stop",
    )
    flow, _, downloader = make("text/plain", b"x", resolved=failed)
    with pytest.raises(FileSourceError) as error:
        await call(flow)
    assert (error.value.code, error.value.retryable) == ("ATTACHMENT_DELETED", False)
    assert downloader.calls == 0


def test_versions_change_with_prompt(monkeypatch):
    from features.experience_agent.integrations.files import flow as file_extraction_flow
    from features.experience_agent.integrations.files.extraction import visual_worker

    before = file_extraction_flow._visual_version()
    monkeypatch.setattr(visual_worker, "PROMPT", visual_worker.PROMPT + " ")
    assert file_extraction_flow._visual_version() != before
    # 결과 검증 규칙이 바뀌어도 이전 규칙으로 저장된 추출본을 재사용하지 않는다.
    monkeypatch.setattr(file_extraction_flow, "VISUAL_RULES", "next")
    assert file_extraction_flow._visual_version() not in {before}
    assert "-next:" in file_extraction_flow._visual_version()


@pytest.mark.asyncio
async def test_pptx_is_converted_and_read_visually(setup, tmp_path, monkeypatch):
    make, call, _, _ = setup
    made = tmp_path / "made.pdf"
    made.write_bytes(pdf_bytes(2))
    soffice = tmp_path / "soffice"
    soffice.write_text(
        '#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--outdir" ] && out="$2"; shift; done\n'
        f'[ -n "$out" ] && mkdir -p "$out" && cp {shlex.quote(str(made))} "$out/input.pdf"\n'
    )
    soffice.chmod(0o755)
    monkeypatch.setenv("LIBREOFFICE_PATH", str(soffice))

    async def runner(path):
        return {"status": "completed", "text": "슬라이드"}

    deck = io.BytesIO()
    with zipfile.ZipFile(deck, "w") as archive:
        archive.writestr("ppt/slides/slide1.xml", "<sld/>")
    flow, _, _ = make(PPTX_CONTENT_TYPE, deck.getvalue(), runner=runner)
    result = await call(flow)
    assert (result.status, result.extractor, result.unit_count) == ("completed", "pyzerox", 2)


@pytest.mark.parametrize(
    "error,expected_code,expected_retryable",
    [
        (AttachmentDownloadError("resolve_failed", retryable=True), "resolve_failed", True),
        (AttachmentDownloadError("ATTACHMENT4041", retryable=False), "ATTACHMENT4041", False),
        (AttachmentDownloadError("temp_file_error"), "temp_file_error", False),
    ],
)
@pytest.mark.asyncio
async def test_download_refresh_and_temp_file_errors_map_to_file_source_error(
    setup, error, expected_code, expected_retryable
):
    """다운로더의 갱신·임시 파일 오류는 FileSourceError로 변환되어 복구 규칙을 유지한다."""
    make, call, _, _ = setup
    flow, _, downloader = make("text/plain", b"hello")

    @asynccontextmanager
    async def broken_download(**kwargs):
        raise error
        yield  # pragma: no cover

    downloader.download = broken_download
    with pytest.raises(FileSourceError) as exc:
        await call(flow)
    assert (exc.value.code, exc.value.retryable) == (expected_code, expected_retryable)


@pytest.mark.asyncio
async def test_broken_libreoffice_path_does_not_block_text_docx(setup, monkeypatch):
    """LIBREOFFICE_PATH가 잘못돼도 텍스트 전용 DOCX는 파서로 정상 추출된다."""
    from features.experience_agent.integrations.files.extraction import office

    monkeypatch.setattr(office, "_converter_version", None)
    monkeypatch.setenv("LIBREOFFICE_PATH", "/nonexistent/soffice")
    make, call, _, _ = setup
    body = "<w:p><w:r><w:t>텍스트 전용 문서</w:t></w:r></w:p>"
    flow, _, _ = make(DOCX_CONTENT_TYPE, docx_bytes(body))
    result = await call(flow)
    assert (result.status, result.extractor) == ("completed", "parser")


@pytest.mark.asyncio
async def test_lease_lost_at_attempt_limit_returns_interrupted_and_unrecorded_failure_not_in_progress(
    setup,
):
    """실행권 상실 시 재시도 한도를 다시 확인하고, 실패 미기록 오류는 진행 중으로 오판하지 않는다."""
    from features.experience_agent.storage.file_extraction import ExtractionLeaseLostError

    make, call, db, _ = setup
    flow, _, _ = make("text/plain", b"hello")

    # 1) 초기 renew가 DB 오류로 실패(실패 미기록)하면 running 행을 in_progress로 오판하지 않고 failed를 반환한다.
    async def broken_renew(lease):
        raise RuntimeError("db glitch")

    flow._repository.renew = broken_renew
    failed = await call(flow)
    assert (failed.status, failed.error_code) == ("failed", "extraction_failed")

    # 2) 마지막 시도(attempt_count=2)에서 실행권이 만료되면 in_progress 대신 extraction_interrupted를 반환한다.
    await db.execute(
        "UPDATE ai_file_extraction SET status='failed', error_code='err', owner_token=NULL, "
        "lease_expires_at=NULL WHERE id=$1",
        failed.extraction_id,
    )

    async def expire_and_lose(lease):
        await db.execute(
            "UPDATE ai_file_extraction SET lease_expires_at=clock_timestamp()-interval '1 second' "
            "WHERE id=$1",
            lease.extraction_id,
        )
        raise ExtractionLeaseLostError()

    flow._repository.renew = expire_and_lose
    lost = await call(flow)
    assert (lost.status, lost.error_code) == ("failed", "extraction_interrupted")


@pytest.mark.asyncio
async def test_fail_lease_lost_returns_replacement_completed_result(setup):
    """추출 오류 뒤 fail() 시점에 이미 다른 호출이 완료했으면 실패 대신 완료 결과를 반환한다."""
    from features.experience_agent.storage.file_extraction import ExtractionUnit

    make, call, db, _ = setup
    flow, _, _ = make("text/plain", b"hello")
    original_fail = flow._repository.fail

    async def broken_units(*args, **kwargs):
        raise RuntimeError("extractor boom")
        yield  # pragma: no cover

    async def replaced_before_fail(lease, *, code, message=None):
        await db.execute(
            "UPDATE ai_file_extraction SET lease_expires_at=clock_timestamp()-interval '1 second' "
            "WHERE id=$1",
            lease.extraction_id,
        )
        replacement = await flow._repository.claim(
            user_id=lease.user_id,
            attachment_id=flow._catalog.file.attachment_id,
            source_version=flow._catalog.file.source_version,
            pipeline_version="text-1",
            extractor="parser",
            max_attempts=5,
        )
        assert replacement is not None
        await flow._repository.save_unit(
            replacement,
            ExtractionUnit(
                unit_no=1, location_type="segment", status="completed", text="교체 완료"
            ),
        )
        await flow._repository.finish(replacement, unit_count=1)
        await original_fail(lease, code=code, message=message)

    flow._units = broken_units
    flow._repository.fail = replaced_before_fail
    result = await call(flow)
    assert result.status == "completed" and result.unit_count == 1
