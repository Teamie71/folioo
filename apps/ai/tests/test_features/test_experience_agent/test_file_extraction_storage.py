"""프로그램 설명: 파일 추출 저장과 실행권 보호 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 동시 확보·만료 인수·구간 재시도 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 실패 페이지 단일 재추출 검증 [FO-248] |
"""

import asyncio
from dataclasses import replace
from uuid import uuid4

import pytest
import pytest_asyncio

from features.experience_agent.storage.file_extraction import (
    ExtractionIncompleteError,
    ExtractionLeaseLostError,
    ExtractionUnit,
    FileExtractionRepository,
)


@pytest_asyncio.fixture
async def extraction(clean_db, user_id):
    attachment_id = uuid4()
    await clean_db.execute("INSERT INTO attachment(id) VALUES($1)", attachment_id)
    repo = FileExtractionRepository(clean_db, lease_seconds=60)
    params = dict(
        user_id=int(user_id),
        attachment_id=attachment_id,
        source_version="gcs:123",
        pipeline_version="v1",
        extractor="parser",
    )
    try:
        yield repo, params, clean_db
    finally:
        await clean_db.execute(
            "DELETE FROM ai_file_extraction WHERE attachment_id=$1", attachment_id
        )
        await clean_db.execute("DELETE FROM attachment WHERE id=$1", attachment_id)


def unit(number, *, status="completed", text="원문", code=None):
    return ExtractionUnit(
        unit_no=number,
        location_type="segment",
        status=status,
        text=text,
        error_code=code,
    )


@pytest.mark.asyncio
async def test_concurrent_claim_and_stale_owner(extraction):
    repo, params, db = extraction
    results = await asyncio.gather(*(repo.claim(**params) for _ in range(8)))
    leases = [item for item in results if item]
    assert len(leases) == 1
    old = leases[0]
    assert await repo.renew(old)
    await db.execute(
        "UPDATE ai_file_extraction SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",
        old.extraction_id,
    )
    assert not await repo.renew(old)
    new = await repo.claim(**params)
    assert new and new.owner_token != old.owner_token
    with pytest.raises(ExtractionLeaseLostError):
        await repo.save_unit(old, unit(1))
    with pytest.raises(ExtractionLeaseLostError):
        await repo.fail(old, code="late")
    assert (
        await db.fetchval(
            "SELECT count(*) FROM ai_file_extraction_unit WHERE extraction_id=$1",
            old.extraction_id,
        )
        == 0
    )
    await repo.save_unit(new, unit(1))
    assert await repo.finish(new, unit_count=1) == "completed"
    assert await repo.claim(**params) is None


@pytest.mark.asyncio
async def test_partial_retry_keeps_successful_pages(extraction):
    repo, params, db = extraction
    lease = await repo.claim(**params)
    await repo.save_unit(lease, unit(1, text="첫 페이지"))
    await repo.save_unit(lease, unit(2, status="failed", text="", code="TIMEOUT"))
    assert await repo.finish(lease, unit_count=2) == "partial"
    retry = await repo.claim(**params)
    assert retry and retry.extraction_id == lease.extraction_id
    with pytest.raises(ValueError):
        await repo.save_unit(retry, unit(1, text="바뀐 내용"))
    await repo.save_unit(retry, unit(2, text="두 번째 페이지"))
    assert await repo.finish(retry, unit_count=2) == "completed"
    rows = await db.fetch(
        "SELECT unit_no,text,status,error_code FROM ai_file_extraction_unit WHERE extraction_id=$1 ORDER BY unit_no",
        retry.extraction_id,
    )
    assert [(r["text"], r["status"], r["error_code"]) for r in rows] == [
        ("첫 페이지", "completed", None),
        ("두 번째 페이지", "completed", None),
    ]


@pytest.mark.asyncio
async def test_incomplete_failure_and_user_isolation(extraction):
    repo, params, db = extraction
    lease = await repo.claim(**params)
    await repo.save_unit(lease, unit(2))
    with pytest.raises(ExtractionIncompleteError):
        await repo.finish(lease, unit_count=2)
    with pytest.raises(ExtractionLeaseLostError):
        await repo.save_unit(replace(lease, user_id=lease.user_id + 1), unit(1))
    await repo.fail(lease, code="DOWNLOAD_FAILED")
    row = await db.fetchrow(
        "SELECT status,error_code,owner_token FROM ai_file_extraction WHERE id=$1",
        lease.extraction_id,
    )
    assert (row["status"], row["error_code"], row["owner_token"]) == (
        "failed",
        "DOWNLOAD_FAILED",
        None,
    )
    assert await repo.claim(**{**params, "extractor": "pyzerox"}) is None


@pytest.mark.asyncio
async def test_visual_job_renews_and_retries_only_failed_page(extraction):
    import io

    import pypdfium2 as pdfium

    from features.experience_agent.integrations.files.extraction.visual_job import (
        run_visual_extraction_job,
    )

    repo, params, db = extraction
    repo = FileExtractionRepository(db, lease_seconds=1)
    params["extractor"] = "pyzerox"
    lease = await repo.claim(**params)
    await repo.save_unit(
        lease,
        ExtractionUnit(unit_no=1, location_type="original_page", status="completed", text="기존"),
    )
    await repo.save_unit(
        lease,
        ExtractionUnit(
            unit_no=2,
            location_type="original_page",
            status="failed",
            error_code="visual_timeout",
        ),
    )
    assert await repo.finish(lease, unit_count=2) == "partial"
    lease = await repo.claim(**params)
    with pdfium.PdfDocument.new() as pdf:
        pdf.new_page(30, 30).close()
        pdf.new_page(30, 30).close()
        source = io.BytesIO()
        pdf.save(source)
        source.seek(0)
    calls = []

    async def runner(path):
        calls.append(path.name)
        await asyncio.sleep(1.3)
        return {"status": "completed", "text": "복구"}

    assert (
        await run_visual_extraction_job(
            source,
            content_type="application/pdf",
            repository=repo,
            lease=lease,
            runner=runner,
        )
        == "completed"
    )
    assert calls == ["page-2.pdf"]
    rows = await db.fetch(
        "SELECT text FROM ai_file_extraction_unit WHERE extraction_id=$1 ORDER BY unit_no",
        lease.extraction_id,
    )
    assert [r["text"] for r in rows] == ["기존", "복구"]


@pytest.mark.asyncio
async def test_visual_job_stops_when_lease_lost(extraction):
    import io

    import pypdfium2 as pdfium

    from features.experience_agent.integrations.files.extraction.visual_job import (
        run_visual_extraction_job,
    )

    repo, params, db = extraction
    repo = FileExtractionRepository(db, lease_seconds=1)
    params["extractor"] = "pyzerox"
    lease = await repo.claim(**params)
    with pdfium.PdfDocument.new() as pdf:
        pdf.new_page(30, 30).close()
        source = io.BytesIO()
        pdf.save(source)
        source.seek(0)
    started = asyncio.Event()
    cancelled = asyncio.Event()

    async def runner(path):
        started.set()
        try:
            await asyncio.sleep(10)
        finally:
            cancelled.set()

    task = asyncio.create_task(
        run_visual_extraction_job(
            source,
            content_type="application/pdf",
            repository=repo,
            lease=lease,
            runner=runner,
        )
    )
    await started.wait()
    await db.execute(
        "UPDATE ai_file_extraction SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",
        lease.extraction_id,
    )
    replacement = await repo.claim(**params)
    with pytest.raises(ExtractionLeaseLostError):
        await task
    assert cancelled.is_set()
    assert (
        await db.fetchval(
            "SELECT count(*) FROM ai_file_extraction_unit WHERE extraction_id=$1",
            lease.extraction_id,
        )
        == 0
    )
    assert await repo.renew(replacement)
