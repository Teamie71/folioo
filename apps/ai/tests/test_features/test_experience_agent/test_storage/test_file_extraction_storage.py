"""프로그램 설명: 파일 추출 저장과 실행권 보호 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 동시 확보·만료 인수·구간 재시도 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 실패 페이지 단일 재추출 검증, 부분 결과 보존·한 시점 스냅샷 읽기 검증 [FO-248] |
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


@pytest.mark.asyncio
async def test_save_unit_failure_closes_unit_source_before_returning(extraction):
    """구간 저장이 실패해도 추출 반복자를 닫고 정리가 끝난 뒤 반환한다."""
    from features.experience_agent.integrations.files.extraction.job import run_extraction_job

    repo, params, _ = extraction
    lease = await repo.claim(**params)
    cleaned = False

    async def source(existing):
        nonlocal cleaned
        try:
            yield unit(1, text="1쪽")
            yield unit(1, text="중복 저장으로 ValueError 유발")
        finally:
            await asyncio.sleep(0.02)
            cleaned = True

    with pytest.raises(ValueError):
        await run_extraction_job(source, repository=repo, lease=lease)
    assert cleaned is True


@pytest.mark.asyncio
async def test_failed_retry_preserves_confirmed_partial_result_for_reading(extraction):
    """부분 성공 후 재시도가 취소·실패해도 확정된 부분 결과는 읽을 수 있고 취소 사유도 보존된다."""
    repo, params, db = extraction
    lease = await repo.claim(**params, max_attempts=2)
    await repo.save_unit(lease, unit(1, text="확정된 1쪽"))
    await repo.save_unit(lease, unit(2, status="failed", text="", code="visual_timeout"))
    assert await repo.finish(lease, unit_count=2) == "partial"

    retry = await repo.claim(**params, max_attempts=2)
    assert retry is not None
    await repo.fail(retry, code="extraction_cancelled")

    record = await repo.find(
        user_id=params["user_id"],
        attachment_id=params["attachment_id"],
        source_version=params["source_version"],
        pipeline_versions=[params["pipeline_version"]],
    )
    assert record is not None
    assert (record.status, record.error_code, record.attempt_count, record.has_partial_result) == (
        "failed",
        "extraction_cancelled",
        2,
        True,
    )
    units = await repo.read_units(user_id=params["user_id"], extraction_id=lease.extraction_id)
    assert [(u.unit_no, u.text, u.status) for u in units] == [
        (1, "확정된 1쪽", "completed"),
        (2, "", "failed"),
    ]
    snapshot = await repo.read_snapshot(
        user_id=params["user_id"], extraction_id=lease.extraction_id
    )
    assert snapshot.status == "partial"
    assert snapshot.error_code == "extraction_cancelled"
    assert snapshot.has_text is True
    assert [(u.unit_no, u.text) for u in snapshot.units] == [(1, "확정된 1쪽"), (2, "")]
    assert await repo.claim(**params, max_attempts=2) is None


@pytest.mark.asyncio
async def test_outer_cancellation_propagates_while_cleaning_up_renewal(extraction):
    """finish 성공 뒤 renewal 정리 대기 중 호출자가 취소되면 CancelledError가 전파된다."""
    from features.experience_agent.integrations.files.extraction.job import run_extraction_job

    repo, params, _ = extraction
    lease = await repo.claim(**params)
    second_renew_entered = asyncio.Event()
    cleanup_started = asyncio.Event()
    original_renew = repo.renew
    renew_calls = 0

    async def slow_cancel_renew(target_lease):
        nonlocal renew_calls
        renew_calls += 1
        if renew_calls == 1:
            return await original_renew(target_lease)
        second_renew_entered.set()
        try:
            await asyncio.sleep(10)
        except asyncio.CancelledError:
            cleanup_started.set()
            await asyncio.sleep(0.05)
            raise
        return True

    repo._lease_seconds = 0.03
    repo.renew = slow_cancel_renew

    async def source(existing):
        await asyncio.wait_for(second_renew_entered.wait(), timeout=2)
        yield unit(1, text="완료")

    task = asyncio.create_task(run_extraction_job(source, repository=repo, lease=lease))
    cleanup_wait = asyncio.create_task(cleanup_started.wait())
    try:
        done, _ = await asyncio.wait(
            {task, cleanup_wait}, timeout=2, return_when=asyncio.FIRST_COMPLETED
        )
        assert cleanup_wait in done, f"정리 시작 전 작업 종료: {task.done()}"
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(task, timeout=2)
    finally:
        cleanup_wait.cancel()
        if not task.done():
            task.cancel()
        await asyncio.gather(cleanup_wait, task, return_exceptions=True)
