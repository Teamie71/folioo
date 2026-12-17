"""프로그램 설명: 시각 추출 실행권 갱신과 페이지 저장 연결

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 시각 추출 실행권 갱신과 재시도 연결 [FO-248] |
"""

import asyncio
from contextlib import suppress
from typing import BinaryIO

from features.experience_agent.integrations.visual_extraction import (
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import (
    ExtractionLease,
    ExtractionLeaseLostError,
    FileExtractionRepository,
)


async def run_visual_extraction_job(
    source: BinaryIO,
    *,
    content_type: str,
    repository: FileExtractionRepository,
    lease: ExtractionLease,
    runner: PageRunner | None = None,
) -> str:
    """확보된 실행권을 유지하면서 실패 페이지만 추출해 저장한다."""

    async def heartbeat() -> None:
        while True:
            await asyncio.sleep(min(repository.lease_seconds / 3, 30))
            if not await repository.renew(lease):
                raise ExtractionLeaseLostError()

    async def extract() -> str:
        existing = await repository.completed_units(lease)
        count = 0
        async for unit in extract_visual_units(
            source, content_type=content_type, runner=runner, existing_units=existing
        ):
            count = unit.unit_no
            if unit.unit_no not in existing:
                await repository.save_unit(lease, unit)
        return await repository.finish(lease, unit_count=count)

    if not await repository.renew(lease):
        raise ExtractionLeaseLostError()
    work = asyncio.create_task(extract())
    renewal = asyncio.create_task(heartbeat())
    try:
        done, _ = await asyncio.wait({work, renewal}, return_when=asyncio.FIRST_COMPLETED)
        if work in done:
            return await work
        await renewal
        raise ExtractionLeaseLostError()
    except BaseException:
        work.cancel()
        with suppress(asyncio.CancelledError, Exception):
            await work
        with suppress(ExtractionLeaseLostError, Exception):
            await repository.fail(lease, code="visual_job_interrupted")
        raise
    finally:
        renewal.cancel()
        with suppress(asyncio.CancelledError, Exception):
            await renewal
