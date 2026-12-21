"""프로그램 설명: 경험정리 인증·조회·저장소 오류와 실행 불가 응답

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | 기존 오류 형식 이관 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진·업로드 전용 미사용 오류 제거, 유지 계약 분리 |
| 2026.12.21 | 최진혁 | 턴 첨부 조회 실패 오류 [FO-252] |
| 2026.12.21 | 최진혁 | 첨부 크기 초과(100MB) 오류 [FO-252] |

이관 원본: experience_map/errors.py (작성 정보 미확인).

경험정리 오류 정의와 HTTP/SSE 매핑

두 경로가 있다 (API 명세 2-3).

- 스트림 **시작 전** 오류 → JSON 응답 (`to_response()`)
- 스트림 **시작 후** 오류 → `error` SSE 이벤트 (`to_sse_error()`)

같은 예외가 시점에 따라 다른 형태로 나가므로 한 곳에서 정의한다.

"""

from typing import Literal

from pydantic import BaseModel, Field

SseErrorCode = Literal[
    "validation_failed",
    "commit_conflict",
    "llm_error",
    "node_timeout",
    "stream_error",
    "db_constraint_violation",
    "cancelled",
]

# 과거 오류 payload 호환과 유지한 커밋 오류의 SSE 변환 계약. 삭제한 실행기를 뜻하지 않는다.
SSE_RETRYABLE: dict[str, bool] = {
    "validation_failed": True,
    "commit_conflict": True,
    "llm_error": True,
    "node_timeout": True,
    "stream_error": True,
    "db_constraint_violation": False,
    "cancelled": False,
}


class ErrorResponse(BaseModel):
    """스트림 시작 전 JSON 오류 응답"""

    statusCode: int = Field(..., description="HTTP 상태 코드")  # noqa: N815
    code: str = Field(..., description="기계 판독용 오류 코드")
    message: str = Field(..., description="사용자에게 보여줄 메시지")


class SseErrorPayload(BaseModel):
    """`error` SSE 이벤트의 error 필드"""

    code: str
    failed_node: str | None = None
    retryable: bool = False
    message: str


class ExperienceMapError(Exception):
    """경험정리 기능 예외의 기반 클래스"""

    status_code: int = 500
    code: str = "internal_error"
    message: str = "요청 처리 중 오류가 발생했습니다."
    sse_code: SseErrorCode | None = None
    failed_node: str | None = None

    def __init__(
        self,
        message: str | None = None,
        *,
        failed_node: str | None = None,
    ) -> None:
        self.message = message or self.__class__.message
        self.failed_node = failed_node or self.__class__.failed_node
        super().__init__(self.message)

    @property
    def retryable(self) -> bool:
        """사용자 재시도 버튼 노출 여부"""
        if self.sse_code is None:
            return False
        return SSE_RETRYABLE.get(self.sse_code, False)

    def to_response(self) -> ErrorResponse:
        """스트림 시작 전 JSON 응답으로 변환"""
        return ErrorResponse(statusCode=self.status_code, code=self.code, message=self.message)

    def to_sse_error(self) -> SseErrorPayload:
        """`error` SSE 이벤트 payload로 변환"""
        return SseErrorPayload(
            code=self.sse_code or self.code,
            failed_node=self.failed_node,
            retryable=self.retryable,
            message=self.message,
        )


# ===== 401 / 403 인증 =====


class UnauthorizedError(ExperienceMapError):
    """X-API-Key 검증 실패"""

    status_code = 401
    code = "unauthorized"
    message = "인증에 실패했습니다."


class TicketInvalidError(ExperienceMapError):
    """티켓 서명 불일치"""

    status_code = 401
    code = "ticket_invalid"
    message = "유효하지 않은 티켓입니다."


class TicketExpiredError(ExperienceMapError):
    """티켓 만료"""

    status_code = 401
    code = "ticket_expired"
    message = "티켓이 만료되었습니다. 다시 시도해 주세요."


class SessionForbiddenError(ExperienceMapError):
    """티켓 `sid`와 path `session_id` 불일치. 세션 탈취를 막는다."""

    status_code = 403
    code = "session_forbidden"
    message = "해당 세션에 접근할 수 없습니다."


class TicketScopeForbiddenError(ExperienceMapError):
    """조회 전용(`scope=read`) 티켓으로 턴 실행 엔드포인트를 호출했다.

    턴 티켓(`scope=turn`)만 새 턴을 시작할 수 있다 — 조회용 티켓이 턴을 실행할
    수 있으면 조회 목적으로 발급한 짧은 수명 자격증명이 상태 변경까지 허용하는
    셈이라, 발급 목적과 실제 권한이 어긋난다 (메인 서버 2026-09-27 변경).
    """

    status_code = 403
    code = "ticket_scope_forbidden"
    message = "이 티켓으로는 턴을 실행할 수 없습니다."


# ===== 404 =====


class SessionNotFoundError(ExperienceMapError):
    status_code = 404
    code = "session_not_found"
    message = "세션을 찾을 수 없습니다."


class RequestNotFoundError(ExperienceMapError):
    status_code = 404
    code = "request_not_found"
    message = "요청을 찾을 수 없습니다."


class MapNotInitializedError(ExperienceMapError):
    """메인 서버가 기본 제공 데이터를 아직 만들지 않은 상태"""

    status_code = 404
    code = "map_not_initialized"
    message = "경험 맵이 아직 준비되지 않았습니다."


# ===== 409 / 410 요청 상태 =====


class SessionBusyError(ExperienceMapError):
    """같은 세션에서 다른 요청이 실행 중"""

    status_code = 409
    code = "session_busy"
    message = "다른 요청을 처리 중입니다."


class IdempotencyKeyReusedError(ExperienceMapError):
    """같은 request_id에 다른 request_hash"""

    status_code = 409
    code = "idempotency_key_reused"
    message = "같은 요청 ID로 다른 내용이 전달되었습니다."


class RetryNotAllowedError(ExperienceMapError):
    """마지막 요청이 아니거나 failed 상태가 아님"""

    status_code = 409
    code = "retry_not_allowed"
    message = "재시도할 수 없는 요청입니다."


class RetryExpiredError(ExperienceMapError):
    """재시도 TTL 초과"""

    status_code = 410
    code = "retry_expired"
    message = "재시도 가능 시간이 지났습니다."


# ===== 422 입력 =====


class InvalidRequestError(ExperienceMapError):
    status_code = 422
    code = "invalid_request"
    message = "요청 형식이 올바르지 않습니다."


class AttachmentUnavailableError(ExperienceMapError):
    """티켓의 첨부를 읽을 수 없다(조회 결과 누락·파일별 실패)."""

    status_code = 422
    code = "attachment_unavailable"
    message = "첨부파일을 읽을 수 없어요. 파일을 다시 첨부해 주세요."


class AttachmentResolveFailedError(ExperienceMapError):
    """메인 서버 첨부 조회가 실패했다. 잠시 뒤 다시 시도할 수 있다."""

    status_code = 503
    code = "attachment_resolve_failed"
    message = "첨부파일을 확인하지 못했어요. 잠시 후 다시 시도해 주세요."


class AttachmentTooLargeError(ExperienceMapError):
    """첨부 한 건이 100MB를 넘는다(화면설계서 파일 제한)."""

    status_code = 422
    code = "attachment_too_large"
    message = "100MB를 넘는 파일은 첨부할 수 없어요."


# ===== 스트림 진행 중 실패 (SSE error 이벤트) =====


class CommitConflictError(ExperienceMapError):
    """커밋 충돌을 표현하는 공통 오류. 재조회·보정 횟수는 실행 계층이 결정한다."""

    status_code = 409
    code = "commit_conflict"
    sse_code = "commit_conflict"
    message = "경험 맵이 변경되어 반영하지 못했습니다. 다시 시도해 주세요."


class MapVersionConflictError(CommitConflictError):
    """메인 서버의 현재 맵 버전과 커밋 기준 버전이 다르다.

    클라이언트는 현재 버전을 보존해 전달한다. 변경안 재작성 여부는 호출자가 결정한다.
    """

    code = "map_version_conflict"

    def __init__(self, current_map_version: int | None = None) -> None:
        self.current_map_version = current_map_version
        super().__init__()


class CommitRequestIdReusedError(CommitConflictError):
    """동일 request_id에 다른 커밋 items를 보냈다."""

    code = "request_id_reused"


class UnknownSlotIdError(ExperienceMapError):
    """메인 서버 카탈로그에 없는 slot_id가 포함됐다."""

    status_code = 422
    code = "unknown_slot_id"
    message = "템플릿 카탈로그가 최신 상태가 아닙니다."


class AgentUnavailableError(ExperienceMapError):
    """경험정리 엔진 제거 후 신규 엔진 연결 전까지 실행을 차단한다."""

    status_code = 503
    code = "experience_agent_unavailable"
    message = "경험정리 에이전트를 재개발 중이어서 현재 실행할 수 없습니다."
