"""프로그램 설명: 요청 하나가 단계별로 걸린 시간을 한 줄 로그로 남기기

단계 이름·횟수·시간만 남긴다. 사용자 원문과 생성 결과는 받지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.28
"""

import logging
import time
from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from functools import wraps
from typing import Any

logger = logging.getLogger(__name__)

_steps: ContextVar[dict[str, list[float]] | None] = ContextVar("agent_steps", default=None)


@contextmanager
def measure(name: str) -> Iterator[None]:
    """단계 하나의 시간을 잰다. 기록 중인 요청이 없으면 아무것도 남기지 않는다."""
    steps = _steps.get()
    if steps is None:
        yield
        return
    started = time.perf_counter()
    try:
        yield
    finally:
        steps.setdefault(name, []).append(time.perf_counter() - started)


@contextmanager
def timed_request(request_id: object) -> Iterator[None]:
    """요청이 끝나면 성공·실패와 관계없이 시간을 남긴다. 이미 기록 중이면 그 기록에 더한다."""
    if _steps.get() is not None:
        yield
        return
    steps: dict[str, list[float]] = {}
    token = _steps.set(steps)
    started = time.perf_counter()
    try:
        yield
    finally:
        _steps.reset(token)
        total = time.perf_counter() - started
        parts = [f"{name}={sum(times):.2f}s/{len(times)}회" for name, times in steps.items()]
        # checkpoint 저장처럼 따로 재지 않은 시간이다.
        parts.append(f"other={max(0.0, total - sum(map(sum, steps.values()))):.2f}s")
        logger.info(
            "에이전트 단계별 시간 (request_id=%s, total=%.2fs, %s)",
            request_id,
            total,
            ", ".join(parts),
        )


def timed_turn[T](method: Callable[..., Awaitable[T]]) -> Callable[..., Awaitable[T]]:
    """첫 인자로 턴을 받는 실행기 메서드의 전체 시간을 기록한다."""

    @wraps(method)
    async def wrapper(self: Any, turn: Any, *args: Any, **kwargs: Any) -> T:
        with timed_request(turn.request_id):
            return await method(self, turn, *args, **kwargs)

    return wrapper


__all__ = ["measure", "timed_request", "timed_turn"]
