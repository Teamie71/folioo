"""프로그램 설명: 카카오 요청 상태 조회

새 요청은 아직 에이전트에 연결하지 않아 DB에 접수하기 전에 503으로 거절한다.

작성자: 미확인
최초 작성일: 미확인
"""

from features.experience_agent.channels.kakao.schemas import (
    KakaoTurnRequest,
    KakaoTurnStatusResponse,
)
from features.experience_agent.errors import AgentUnavailableError
from features.experience_agent.storage.kakao import KakaoTurnStore, TurnRow, get_store


class KakaoTurnService:
    """새 엔진 연결 전에는 작업을 접수하지 않는다."""

    def __init__(self, *, store: KakaoTurnStore | None = None) -> None:
        self._store = store

    @property
    def store(self) -> KakaoTurnStore:
        return self._store or get_store()

    async def accept(self, session_id: str, request: KakaoTurnRequest) -> TurnRow:
        """DB 접수·백그라운드 실행 전에 명시적으로 거절한다."""
        raise AgentUnavailableError()

    async def get_status(self, request_id: str, user_id: str) -> KakaoTurnStatusResponse | None:
        row = await self.store.get(request_id, user_id)
        if row is None:
            return None
        return KakaoTurnStatusResponse(
            request_id=row.request_id,
            state=row.state,
            delivery_status=row.delivery_status,
        )


_service: KakaoTurnService | None = None


def get_kakao_service() -> KakaoTurnService:
    """카카오 상태 서비스 싱글톤을 반환한다."""
    global _service
    if _service is None:
        _service = KakaoTurnService()
    return _service


def set_kakao_service(service: KakaoTurnService | None) -> None:
    """테스트에서 카카오 서비스를 주입하거나 초기화한다."""
    global _service
    _service = service
