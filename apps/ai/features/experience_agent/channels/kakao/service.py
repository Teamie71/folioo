"""프로그램 설명: 카카오 기존 턴 상태 조회 및 신규 실행 차단

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-5: 카카오 조회·전달 기반을 신규 패키지로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

이관 출처: experience_map/kakao/service.py. 원본 작성자·최초 작성일은 미확인이다.
현재는 기존 상태 조회만 연결한다. 새 엔진 연결 전 접수는 503으로 차단한다.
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
