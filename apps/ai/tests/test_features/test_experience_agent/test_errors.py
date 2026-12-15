"""프로그램 설명: 유지한 경험정리 오류 응답·커밋 오류 변환 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진·업로드 전용 미사용 오류 테스트 제거 |

경험정리 오류 매핑 테스트
"""

import pytest

from features.experience_agent import errors


@pytest.mark.parametrize(
    "exc_class,status,code",
    [
        (errors.UnauthorizedError, 401, "unauthorized"),
        (errors.TicketInvalidError, 401, "ticket_invalid"),
        (errors.TicketExpiredError, 401, "ticket_expired"),
        (errors.SessionForbiddenError, 403, "session_forbidden"),
        (errors.SessionNotFoundError, 404, "session_not_found"),
        (errors.RequestNotFoundError, 404, "request_not_found"),
        (errors.MapNotInitializedError, 404, "map_not_initialized"),
        (errors.SessionBusyError, 409, "session_busy"),
        (errors.IdempotencyKeyReusedError, 409, "idempotency_key_reused"),
        (errors.RetryNotAllowedError, 409, "retry_not_allowed"),
        (errors.RetryExpiredError, 410, "retry_expired"),
        (errors.InvalidRequestError, 422, "invalid_request"),
    ],
)
def test_http_error_mapping(exc_class, status, code):
    """API 명세 2-3의 HTTP 상태 코드와 code가 일치한다."""
    response = exc_class().to_response()

    assert response.statusCode == status
    assert response.code == code
    assert response.message


def test_error_response_matches_spec_example():
    """API 명세 2-3 예시 JSON 형식과 일치한다."""
    response = errors.SessionBusyError().to_response()

    assert response.model_dump() == {
        "statusCode": 409,
        "code": "session_busy",
        "message": "다른 요청을 처리 중입니다.",
    }


@pytest.mark.parametrize(
    "exc_class,sse_code,retryable",
    [
        (errors.CommitConflictError, "commit_conflict", True),
    ],
)
def test_sse_error_mapping(exc_class, sse_code, retryable):
    """API 명세 6절의 SSE code와 재시도 가능 여부가 일치한다."""
    payload = exc_class(failed_node="refine").to_sse_error()

    assert payload.code == sse_code
    assert payload.retryable is retryable
    assert payload.failed_node == "refine"


def test_sse_error_matches_spec_example():
    payload = errors.CommitConflictError(
        "변경 사항을 반영하지 못했습니다.", failed_node="commit"
    ).to_sse_error()

    assert payload.model_dump() == {
        "code": "commit_conflict",
        "failed_node": "commit",
        "retryable": True,
        "message": "변경 사항을 반영하지 못했습니다.",
    }


def test_http_only_errors_are_not_retryable():
    """SSE code가 없는 오류는 재시도 대상이 아니다."""
    assert errors.SessionBusyError().retryable is False


def test_custom_message_overrides_default():
    exc = errors.InvalidRequestError("request_id는 UUID 문자열이어야 합니다.")

    assert exc.to_response().message == "request_id는 UUID 문자열이어야 합니다."


def test_all_errors_inherit_base():
    """미들웨어가 한 타입으로 잡을 수 있어야 한다."""
    assert issubclass(errors.TicketExpiredError, errors.ExperienceMapError)
