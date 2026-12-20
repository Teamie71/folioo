"""프로그램 설명: 추출 실행권 유지와 구간 저장 공통 작업

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 파서·시각 추출 공통 실행권 갱신·저장·실패 코드 기록·integrations/files 패키지로 이동, 추출기 닫힘 정리(aclosing), 실패 기록 저장 알림, 갱신 작업 정리 [FO-248] |
"""

import asyncio
from collections.abc import AsyncGenerator, Callable
from contextlib import aclosing, suppress

from features.experience_agent.storage.file_extraction import (
    ExtractionLease,
    ExtractionLeaseLostError,
    ExtractionUnit,
    FileExtractionRepository,
)

UnitSource = Callable[[dict[int, ExtractionUnit]], AsyncGenerator[ExtractionUnit, None]]


def failure_code(error: BaseException) -> str:
    """추출기가 정한 코드만 저장하고 그 밖의 예외 내용은 남기지 않는다."""
    code = getattr(error, "code", None)
    if isinstance(code, str) and code.strip():
        return code
    if isinstance(error, asyncio.CancelledError):
        return "extraction_cancelled"
    return "extraction_failed"


async def run_extraction_job(
    units: UnitSource,
    *,
    repository: FileExtractionRepository,
    lease: ExtractionLease,
    on_failure_recorded: Callable[[], None] | None = None,
    on_lease_lost: Callable[[], None] | None = None,
) -> str:
    """확보된 실행권을 유지하면서 이미 완료한 구간은 건너뛰고 새 구간만 저장한다."""

    async def heartbeat() -> None:
        while True:
            await asyncio.sleep(min(repository.lease_seconds / 3, 30))
            if not await repository.renew(lease):
                raise ExtractionLeaseLostError()

    async def extract() -> str:
        existing = await repository.completed_units(lease)
        count = 0
        async with aclosing(units(existing)) as stream:
            async for unit in stream:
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
    except BaseException as error:
        work.cancel()
        with suppress(asyncio.CancelledError, Exception):
            await work
        if not isinstance(error, ExtractionLeaseLostError):
            try:
                await repository.fail(lease, code=failure_code(error))
            except ExtractionLeaseLostError:
                if on_lease_lost is not None:
                    on_lease_lost()
            except Exception:
                pass
            else:
                if on_failure_recorded is not None:
                    on_failure_recorded()
        raise
    finally:
        renewal.cancel()
        await asyncio.gather(renewal, return_exceptions=True)
