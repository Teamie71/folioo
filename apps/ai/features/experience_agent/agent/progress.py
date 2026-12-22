"""프로그램 설명: 실행 단계 진행 알림(SSE node_status)

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 에이전트 판단·도구별·저장 단계 이름과 고정 문구, 알림 실패가 실행을 막지 않는 단계 표시 [FO-252] |
| 2026.12.22 | 최진혁 | 블록 편집·저장 이력 조회 진행 단계 추가 [FO-254] |

단계 이름은 화면 계약이다. 새 도구를 추가하면 STEP_PHRASES에도 넣어야 진행 상황이 보인다.
"""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Literal

logger = logging.getLogger(__name__)

StepName = Literal[
    "agent",
    "conversation_lookup",
    "experience_lookup",
    "file_lookup",
    "experience_organize",
    "block_edit",
    "map_change_lookup",
    "commit",
]
StepStatus = Literal["running", "completed", "failed"]

STEP_PHRASES: dict[str, str] = {
    "agent": "요청 내용을 살펴보고 있어요.",
    "conversation_lookup": "이전 대화를 확인하고 있어요.",
    "experience_lookup": "경험 맵을 확인하고 있어요.",
    "file_lookup": "첨부파일을 읽고 있어요.",
    "experience_organize": "경험을 정리하고 있어요.",
    "block_edit": "경험 맵의 변경 내용을 준비하고 있어요.",
    "map_change_lookup": "이전 저장 결과를 확인하고 있어요.",
    "commit": "경험 맵에 저장하고 있어요.",
}

Progress = Callable[[StepName, StepStatus], Awaitable[None]]


async def _notify(progress: Progress, name: StepName, status: StepStatus) -> None:
    try:
        await progress(name, status)
    except Exception:
        # 화면 알림이 실패해도 실행과 저장은 계속한다.
        logger.warning("진행 상황을 알리지 못했습니다: %s %s", name, status)


@asynccontextmanager
async def step(progress: Progress | None, name: str) -> AsyncIterator[None]:
    """단계 시작·완료·실패를 알린다. 화면 계약에 없는 단계는 알리지 않는다."""
    if progress is None or name not in STEP_PHRASES:
        yield
        return
    await _notify(progress, name, "running")  # type: ignore[arg-type]
    try:
        yield
    except Exception:
        await _notify(progress, name, "failed")  # type: ignore[arg-type]
        raise
    await _notify(progress, name, "completed")  # type: ignore[arg-type]


__all__ = ["STEP_PHRASES", "Progress", "StepName", "StepStatus", "step"]
