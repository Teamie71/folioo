"""프로그램 설명: 경험정리 실행을 SSE 응답으로 내보내기

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 실행과 화면 연결 분리, 대기 중 ping, 실행 중 오류의 error 이벤트 변환 [FO-252] |

실행은 별도 작업으로 돌린다. 화면 연결이 끊겨도 실행·저장은 끝까지 진행하고,
화면은 상태 조회(`GET /state`, `GET /requests/{request_id}`)로 결과를 복구한다.
"""

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any

from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.schemas.experience_map import (
    ErrorEvent,
    ErrorEventPayload,
    PingEvent,
    ProcessingCompleteEvent,
)
from features.experience_agent.errors import ExperienceMapError

logger = logging.getLogger(__name__)

# 이벤트가 없을 때 연결 유지를 위해 ping을 보내는 간격(초).
PING_SECONDS = 15.0

STREAM_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}

Emit = Callable[[BaseModel], Awaitable[None]]

# 화면 연결과 별개로 끝까지 실행할 작업. 참조를 들고 있어야 중간에 사라지지 않는다.
_running: set[asyncio.Task] = set()


def encode(event: BaseModel) -> str:
    """`event:` 줄은 type과 같고 `data:` 줄은 이벤트 JSON이다."""
    return f"event: {event.type}\ndata: {event.model_dump_json()}\n\n"  # type: ignore[attr-defined]


def _failure(request_id: str, code: str, message: str) -> list[BaseModel]:
    return [
        ErrorEvent(error=ErrorEventPayload(code=code, message=message)),
        ProcessingCompleteEvent(request_id=request_id, status="failed"),
    ]


def stream_run(
    run: Callable[[Emit], Awaitable[Any]],
    *,
    request_id: str,
    ping_seconds: float = PING_SECONDS,
) -> StreamingResponse:
    """`run(emit)`을 시작하고 넘겨받은 이벤트를 SSE로 보낸다."""
    queue: asyncio.Queue[BaseModel | None] = asyncio.Queue()
    listening = True

    async def emit(event: BaseModel) -> None:
        if listening:
            queue.put_nowait(event)

    async def job() -> None:
        try:
            await run(emit)
        except ExperienceMapError as exc:
            for event in _failure(request_id, exc.code, exc.message):
                await emit(event)
        except Exception:
            logger.exception("경험정리 실행 중 예기치 못한 오류")
            for event in _failure(
                request_id, "internal_error", "요청을 처리하지 못했어요. 다시 시도해 주세요."
            ):
                await emit(event)
        finally:
            queue.put_nowait(None)

    task = asyncio.create_task(job())
    _running.add(task)
    task.add_done_callback(_running.discard)

    async def body() -> AsyncIterator[str]:
        nonlocal listening
        try:
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=ping_seconds)
                except TimeoutError:
                    yield encode(PingEvent())
                    continue
                if event is None:
                    return
                yield encode(event)
        finally:
            # 연결이 끊기면 이벤트만 버리고 실행은 계속한다.
            listening = False

    return StreamingResponse(body(), media_type="text/event-stream", headers=STREAM_HEADERS)


__all__ = ["PING_SECONDS", "encode", "stream_run"]
