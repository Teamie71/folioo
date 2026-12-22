"""프로그램 설명: 시각 추출을 저장 작업(job)에 연결

실행권을 유지하면서 아직 읽지 못한 쪽만 추출해 저장한다.

작성자: 최진혁
최초 작성일: 2026.12.17
"""

from typing import BinaryIO

from features.experience_agent.integrations.files.extraction.job import run_extraction_job
from features.experience_agent.integrations.files.extraction.visual import (
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import (
    ExtractionLease,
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
    return await run_extraction_job(
        lambda existing: extract_visual_units(
            source, content_type=content_type, runner=runner, existing_units=existing
        ),
        repository=repository,
        lease=lease,
    )
