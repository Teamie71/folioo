"""프로그램 설명: 시각 추출 실행권 갱신과 페이지 저장 연결

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 시각 추출 실행권 갱신과 재시도 연결 [FO-248] |
| 2026.12.18 | 최진혁 | 공통 추출 작업으로 이동하고 실패 코드를 추출기 기준으로 기록·integrations/files 패키지로 이동 [FO-248] |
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
