"""프로그램 설명: 경험정리 세션·대화·기존 결과 조회 서비스

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-4: 기존 조회 서비스·취소 표시·실행 차단을 신규 패키지로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 인증 기반과 분리된 세션·대화·요청 저장소를 사용하도록 연결 |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

이관 출처: experience_map/service.py. 원본 작성자·최초 작성일은 미확인이다.
현재는 세션 생성·기록 조회·기존 취소 표시와 실행 차단만 담당한다.
새 엔진 연결 전까지 실행·복구 작업을 시작하지 않는다. 기존 기록 조회는 상태를 변경하지 않는다.
Context 구성·도구 실행·변경안 검증·백엔드 저장·독립 중단 통지 연결은 후속 구현이다.
"""

from app.schemas.experience_map import (
    MessageItem,
    MessagesResponse,
    RequestErrorInfo,
    RequestStateResponse,
    SessionStateResponse,
    SuggestionInfo,
)
from features.experience_agent.errors import (
    AgentUnavailableError,
    InvalidRequestError,
    RequestNotFoundError,
    SessionNotFoundError,
)
from features.experience_agent.storage import ExperienceRepository, get_repository
from features.experience_agent.storage.models import RequestRow


class ExperienceMapService:
    """저장된 기록 조회와 사용자 취소 표시만 담당한다."""

    def __init__(self, repository: ExperienceRepository | None = None) -> None:
        self._repository = repository

    @property
    def repository(self) -> ExperienceRepository:
        return self._repository or get_repository()

    async def require_session(self, user_id: str, session_id: str) -> None:
        """현재 사용자의 세션인지 확인한다."""
        if await self.repository.sessions.get_session(user_id, session_id) is None:
            raise SessionNotFoundError()

    async def require_execution_available(self, user_id: str, session_id: str) -> None:
        """요청·파일을 저장하기 전에 재개발 중임을 알린다."""
        await self.require_session(user_id, session_id)
        raise AgentUnavailableError()

    async def create_session(self, user_id: str, block_id: str) -> tuple[str, str]:
        session = await self.repository.sessions.get_or_create_session(user_id, block_id)
        latest = await self.repository.requests.get_latest_request(user_id, session.session_id)
        status = latest.status if latest and latest.status in {"running", "failed"} else "ready"
        return session.session_id, status

    async def get_session_state(self, user_id: str, session_id: str) -> SessionStateResponse:
        """과거 실행 상태를 읽는다. 만료 요청 자동 복구나 재실행은 하지 않는다."""
        await self.require_session(user_id, session_id)
        latest = await self.repository.requests.get_latest_request(user_id, session_id)
        if latest is None:
            return SessionStateResponse(session_id=session_id, status="ready")
        return SessionStateResponse(
            session_id=session_id,
            status=latest.status if latest.status != "completed" else "ready",
            active_request_id=latest.request_id,
            retryable=False,
            failed_node=latest.failed_node,
        )

    async def _request_in_session(
        self, user_id: str, session_id: str, request_id: str
    ) -> RequestRow:
        await self.require_session(user_id, session_id)
        row = await self.repository.requests.get_request(user_id, request_id)
        if row is None or row.session_id != session_id:
            raise RequestNotFoundError()
        return row

    async def get_request_state(
        self, user_id: str, session_id: str, request_id: str
    ) -> RequestStateResponse:
        return _to_request_state(await self._request_in_session(user_id, session_id, request_id))

    async def cancel_request(self, user_id: str, session_id: str, request_id: str) -> None:
        """기존 취소 플래그만 기록한다. 실행 종료를 보장하는 API가 아니다."""
        await self._request_in_session(user_id, session_id, request_id)
        if not await self.repository.requests.request_cancellation(user_id, request_id):
            raise RequestNotFoundError()

    async def get_messages(
        self,
        user_id: str,
        session_id: str,
        *,
        cursor: str | None,
        limit: int,
    ) -> MessagesResponse:
        """재접속 시 지난 대화를 이어서 보여줄 때 조회한다."""
        await self.require_session(user_id, session_id)
        parsed_cursor = None
        if cursor is not None:
            try:
                parsed_cursor = int(cursor)
            except ValueError as exc:
                raise InvalidRequestError("cursor 형식이 올바르지 않습니다.") from exc

        rows, next_cursor = await self.repository.messages.list_messages(
            user_id, session_id, cursor=parsed_cursor, limit=limit
        )
        return MessagesResponse(
            messages=[
                MessageItem(
                    request_id=row.request_id,
                    user_message=row.user_message,
                    ai_responses=row.ai_responses,
                    attachments=row.attachments,
                    status=row.status,
                    can_revert=row.can_revert,
                    channel=row.channel,
                    created_at=row.created_at.isoformat(),
                )
                for row in rows
            ],
            next_cursor=str(next_cursor) if next_cursor is not None else None,
        )


def _to_request_state(row: RequestRow) -> RequestStateResponse:
    suggestion = None
    if row.suggestion:
        suggestion = SuggestionInfo(
            gap=row.suggestion.get("gap"), message=row.suggestion.get("message", "")
        )

    error = None
    if row.error:
        error = RequestErrorInfo(
            code=row.error.get("code", "internal_error"),
            failed_node=row.error.get("failed_node") or row.failed_node,
            retryable=False,
            message=row.error.get("message", ""),
        )

    return RequestStateResponse(
        request_id=row.request_id,
        status=row.status,
        result=row.result,
        suggestion=suggestion,
        error=error,
    )


_service: ExperienceMapService | None = None


def get_service() -> ExperienceMapService:
    """조회 서비스 싱글톤을 반환한다."""
    global _service
    if _service is None:
        _service = ExperienceMapService()
    return _service


def set_service(service: ExperienceMapService | None) -> None:
    """테스트에서 조회 서비스를 주입하거나 초기화한다."""
    global _service
    _service = service
