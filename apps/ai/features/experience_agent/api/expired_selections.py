"""프로그램 설명: 고르지 않고 시간이 지난 경험 선택을 찾아 모든 경험으로 정리하는 반복 작업

웹 화면이나 카카오 메시지가 없어도 서버가 스스로 정리를 시작한다. 결과는 대화 기록에 남는다.
같은 선택을 여러 서버가 찾아도 실행권을 얻은 한 곳만 정리한다.

작성자: 최진혁
최초 작성일: 2026.12.30
"""

import asyncio
import logging

from features.experience_agent.api.service import ExperienceMapService

logger = logging.getLogger(__name__)

CHECK_INTERVAL_SECONDS = 15.0
"""시간이 지난 선택을 찾는 간격."""

MAX_RUNNING = 3
"""한 서버가 동시에 정리하는 수. 밀린 선택이 많아도 AI 호출이 몰리지 않게 한다."""


class ExpiredSelectionWorker:
    """시간이 지난 선택을 주기적으로 찾아 뒤에서 정리한다."""

    def __init__(self, service: ExperienceMapService) -> None:
        self._service = service
        self._loop: asyncio.Task[None] | None = None
        self._jobs: dict[str, asyncio.Task[None]] = {}

    def start(self) -> None:
        if self._loop is None:
            self._loop = asyncio.create_task(self._run())

    async def shutdown(self) -> None:
        """반복과 정리를 멈춘다. 정리하던 요청은 실행권이 끝난 뒤 다음 확인에서 처리한다."""
        tasks = [*self._jobs.values(), *([self._loop] if self._loop else [])]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self._loop = None

    async def _run(self) -> None:
        while True:
            try:
                await self.check()
            except Exception as error:
                logger.error("시간이 지난 선택을 찾지 못했습니다 (%s)", type(error).__name__)
            await asyncio.sleep(CHECK_INTERVAL_SECONDS)

    async def check(self) -> None:
        """남은 자리만큼 시간이 지난 선택의 정리를 시작한다."""
        room = MAX_RUNNING - len(self._jobs)
        if room <= 0:
            return
        for user_id, request_id in await self._service.repository.requests.list_expired_selections(
            limit=room
        ):
            if request_id not in self._jobs:
                task = asyncio.create_task(self._settle(user_id, request_id))
                self._jobs[request_id] = task
                task.add_done_callback(lambda _, key=request_id: self._jobs.pop(key, None))

    async def _settle(self, user_id: str, request_id: str) -> None:
        try:
            await self._service.settle_request(user_id, request_id)
        except Exception as error:
            # 사용자 원문이 섞일 수 있어 오류 종류만 남긴다.
            logger.error(
                "시간이 지난 선택을 정리하지 못했습니다 (request_id=%s, %s)",
                request_id,
                type(error).__name__,
            )


__all__ = ["ExpiredSelectionWorker"]
