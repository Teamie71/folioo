"""프로그램 설명: 변경안 저장과 저장 결과 확인

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | 백엔드 이관·활동 버전 계약·UUID 비교 보완 [FO-246] |
| 2026.12.15 | 최진혁 | 인증·설정 참조 전환 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-245: 폐기한 실패 사용량 복구 호출 제거 |

경험정리 메인 서버 커밋 API 클라이언트

경험 맵 쓰기는 메인 서버만 수행한다. 이 모듈은 HTTP 계약과 오류 분류만 담당하며,
충돌 이후 재조회·변경안 재작성 여부는 신규 실행 계층이 결정한다.

이관 출처: experience_map/main_client.py. 원본 코드의 작성자·최초 작성일은 미확인이다.
활동 ID·활동 버전·이동·배치·explicit_request와 새 오류 계약을 전송·해석한다.
기존 호출과 과거 결과의 누락 필드도 지원한다. 원문 대조·맵 검증·새 실행 계층 연결은 별도다.
"""

import logging
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

import httpx
from pydantic import ValidationError

from common.http_client import MainServerError, get_http_client
from features.experience_agent.errors import (
    CommitRequestIdReusedError,
    MapNotInitializedError,
    MapVersionConflictError,
    UnknownSlotIdError,
)
from features.experience_agent.integrations.contracts import (
    CommitFailureDetails,
    CommitItem,
    CommitRequest,
    CommitResult,
)
from features.experience_agent.integrations.map.templates import (
    TemplateCatalogClient,
    get_template_catalog_client,
)

logger = logging.getLogger(__name__)

COMMIT_PATH = "/api/v1/experience-map/commit"
COMMIT_RECOVERY_PATH = "/api/v1/experience-map/commit/{request_id}"

HttpRequest = Callable[..., Awaitable[httpx.Response]]


class BackendCommitError(MainServerError):
    """원본 오류와 작업별 보정 조건을 보존한다. 자동 보정·재전송은 하지 않는다."""

    def __init__(self, status_code: int, error: dict[str, Any]) -> None:
        self.backend_code = error.get("errorCode") or error.get("code")
        self.details: CommitFailureDetails | None = None
        raw_details = error.get("details")
        if isinstance(raw_details, dict):
            try:
                self.details = CommitFailureDetails.model_validate(raw_details)
            except ValidationError:
                # 모르는 형식도 원본 error에는 보존한다. 임의로 recovery를 만들지 않는다.
                pass
        message = (
            self.details.reason
            if self.details is not None
            else str(error.get("message") or error.get("reason") or "메인 서버 커밋 요청 실패")
        )
        super().__init__(status_code, message, error)


class ActivityVersionConflictError(BackendCommitError):
    """HTTP 409 활동 버전 충돌. 최신 활동 재조회·변경안 재검증은 호출자가 수행한다."""


SERVER_ERROR_CODE_MAP = {
    "EXPERIENCE_MAP4091": "map_version_conflict",
    "EXPERIENCE_MAP4092": "request_id_reused",
    "EXPERIENCE_MAP4223": "unknown_slot_id",
    "EXPERIENCE_MAP404": "map_not_initialized",
}


class CommitRecoveryResult:
    """커밋 응답 유실 뒤 조회한 결과"""

    def __init__(self, committed: bool, result: CommitResult | None = None) -> None:
        self.committed = committed
        self.result = result


class ExperienceMapMainClient:
    """커밋·커밋 복구 API 클라이언트

    일반 HTTP 재시도 래퍼를 쓰지 않는다. 커밋은 쓰기 요청이라 네트워크 오류를
    자동 재전송하면 중복 반영 여부가 불분명해진다. 응답 유실은 `get_commit()`으로
    확인한다.
    """

    def __init__(
        self,
        *,
        request: HttpRequest | None = None,
        catalog_client: TemplateCatalogClient | None = None,
    ) -> None:
        self._request = request
        self._catalog_client = catalog_client or get_template_catalog_client()

    async def commit(
        self,
        *,
        user_id: str,
        request_id: str,
        base_map_version: int,
        items: list[CommitItem],
        activity_id: str | None = None,
        base_activity_version: int | None = None,
    ) -> CommitResult:
        """커밋 요청을 보낸다.

        새 호출은 activity_id·base_activity_version을 함께 제공한다.
        기존 상세정보 없는 unknown_slot_id만 한 번 재시도한다.
        새 구조화 오류는 조건·다음 행동을 보존해 호출자에게 전달한다.
        """
        request = CommitRequest(
            user_id=user_id,
            request_id=request_id,
            base_map_version=base_map_version,
            activity_id=activity_id,
            base_activity_version=base_activity_version,
            items=items,
        )
        payload = request.model_dump(mode="json", exclude_none=True)

        try:
            return await self._commit_once(payload)
        except UnknownSlotIdError:
            if activity_id is not None:
                raise
            logger.warning("unknown_slot_id 수신 - 템플릿 카탈로그 강제 갱신")
            await self._catalog_client.refresh()
            return await self._commit_once(payload)

    async def get_commit(self, request_id: str) -> CommitRecoveryResult:
        """응답 유실 뒤 request_id의 실제 커밋 여부를 조회한다."""
        raw_result = await self._request_result(
            "GET", COMMIT_RECOVERY_PATH.format(request_id=request_id)
        )
        if not isinstance(raw_result, dict):
            raise MainServerError(502, "커밋 복구 응답이 객체가 아닙니다.")

        committed = raw_result.get("committed")
        if not isinstance(committed, bool):
            raise MainServerError(502, "커밋 복구 응답에 committed가 없습니다.")
        if not committed:
            return CommitRecoveryResult(committed=False)

        raw_commit = raw_result.get("result")
        if not isinstance(raw_commit, dict):
            raise MainServerError(502, "완료된 커밋 복구 응답에 result가 없습니다.")
        return CommitRecoveryResult(
            committed=True, result=_to_commit_result(raw_commit, request_id)
        )

    async def _commit_once(self, payload: dict[str, Any]) -> CommitResult:
        result = await self._request_result("POST", COMMIT_PATH, json=payload)
        if not isinstance(result, dict):
            raise MainServerError(502, "커밋 응답이 객체가 아닙니다.")
        parsed = _to_commit_result(result, str(payload["request_id"]))
        if payload.get("activity_id") is not None and (
            parsed.activity_id != payload["activity_id"]
            or parsed.previous_activity_version is None
            or parsed.activity_version is None
        ):
            raise MainServerError(
                502, "새 커밋 응답의 활동 ID·활동 버전이 없거나 일치하지 않습니다."
            )
        if payload.get("activity_id") is not None:
            expected = {item["item_id"]: item["action"] for item in payload["items"]}
            actual = {item.item_id: item.action for item in parsed.applied}
            if len(actual) != len(parsed.applied) or actual != expected:
                raise MainServerError(
                    502, "새 커밋 응답의 반영 작업이 요청 작업과 일치하지 않습니다."
                )
        return parsed

    async def _request_result(self, method: str, path: str, **kwargs: Any) -> Any:
        request = self._request or get_http_client().request
        try:
            response = await request(method, path, **kwargs)
        except httpx.TimeoutException:
            raise
        except httpx.NetworkError:
            raise

        body = _response_body(response)
        if response.is_success:
            return _success_result(body, response.status_code)
        _raise_commit_error(response.status_code, body)


def _response_body(response: httpx.Response) -> Any:
    """응답 JSON을 읽고 실패 시 공통 HTTP 오류로 바꾼다."""
    try:
        return response.json()
    except Exception as exc:
        raise MainServerError(
            response.status_code, "메인 서버 응답을 JSON으로 파싱할 수 없습니다."
        ) from exc


def _success_result(body: Any, status_code: int) -> Any:
    """기존 메인 서버 envelope과 명세의 직접 응답을 모두 수용한다."""
    if isinstance(body, dict) and "isSuccess" in body:
        if not body["isSuccess"]:
            _raise_commit_error(status_code, body)
        return body.get("result")
    return body


def _raise_commit_error(status_code: int, body: Any) -> None:
    """커밋 계약의 오류 코드를 타입 있는 예외로 올린다."""
    error = _error_body(body)
    details = error.get("details")
    raw_code = error.get("code") or error.get("errorCode")
    detail_code = details.get("code") if isinstance(details, dict) else None
    if (
        raw_code in ("EXPERIENCE_MAP4093", "ACTIVITY_VERSION_CONFLICT")
        or detail_code == "ACTIVITY_VERSION_CONFLICT"
    ):
        raise ActivityVersionConflictError(status_code, error)
    if isinstance(details, dict) and "code" in details:
        raise BackendCommitError(status_code, error)
    code = SERVER_ERROR_CODE_MAP.get(raw_code, raw_code) if isinstance(raw_code, str) else None
    if code == "map_version_conflict":
        details = error.get("details")
        current_version = error.get("current_map_version")
        if current_version is None and isinstance(details, dict):
            current_version = details.get("currentMapVersion")
        try:
            parsed_version = int(current_version) if current_version is not None else None
        except (TypeError, ValueError):
            parsed_version = None
        raise MapVersionConflictError(parsed_version)
    if code == "request_id_reused":
        raise CommitRequestIdReusedError()
    if code == "unknown_slot_id":
        raise UnknownSlotIdError()
    if code == "map_not_initialized":
        raise MapNotInitializedError()
    raise MainServerError(
        status_code,
        str(error.get("message") or error.get("reason") or "메인 서버 커밋 요청 실패"),
        error,
    )


def _error_body(body: Any) -> dict[str, Any]:
    """직접 오류와 기존 envelope 오류에서 code/message를 꺼낸다."""
    if not isinstance(body, dict):
        return {}
    error = body.get("error")
    if isinstance(error, dict):
        return error
    return body


def _to_commit_result(raw: dict[str, Any], request_id: str) -> CommitResult:
    """메인 응답에 SSE 전용 되돌리기 필드를 보완한다."""
    returned_request_id = raw.get("request_id", request_id)
    try:
        same_request = UUID(returned_request_id) == UUID(request_id)
    except (AttributeError, TypeError, ValueError) as exc:
        raise MainServerError(502, "커밋 응답의 요청 ID 형식이 올바르지 않습니다.") from exc
    if not same_request:
        raise MainServerError(502, "커밋 응답의 요청 ID가 일치하지 않습니다.")
    payload = {
        **raw,
        "request_id": returned_request_id,
        "revert_to_version": raw.get("revert_to_version", raw.get("previous_version")),
        # 새 저장 결과의 현재 되돌리기 가능 여부는 별도 확인이 필요하다.
        "can_revert": raw.get("can_revert", "activity_id" not in raw),
    }
    try:
        return CommitResult.model_validate(payload)
    except Exception as exc:
        raise MainServerError(502, "메인 서버 커밋 응답 형식이 올바르지 않습니다.") from exc


__all__ = [
    "COMMIT_PATH",
    "COMMIT_RECOVERY_PATH",
    "ActivityVersionConflictError",
    "BackendCommitError",
    "CommitRecoveryResult",
    "ExperienceMapMainClient",
]
