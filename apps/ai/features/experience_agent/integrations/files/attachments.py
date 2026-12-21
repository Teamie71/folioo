"""프로그램 설명: 백엔드 첨부파일 resolve 계약과 클라이언트

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 요청별 첨부 목록·파일별 결과 조회 [FO-248] |
| 2026.12.18 | 최진혁 | integrations/files 패키지로 이동 [FO-248] |
| 2026.12.21 | 최진혁 | 첨부 1건 최대 크기(100MB) [FO-252] |
"""

from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

import httpx
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError, model_validator

from common.http_client import MainServerError, get_http_client
from features.experience_agent.integrations.contracts import BigintId

RESOLVE_PATH = "/internal/attachments/resolve"
# 화면설계서 파일 제한: 1건당 최대 100MB. 메인 서버 업로드 제한과 같아야 한다.
ATTACHMENT_MAX_BYTES = 100 * 1024 * 1024
HttpRequest = Callable[..., Awaitable[httpx.Response]]


class ResolvedAttachment(BaseModel):
    """읽기 URL은 메모리에서만 사용하며 기본 객체 표현에 포함하지 않는다."""

    model_config = ConfigDict(frozen=True, extra="ignore")
    attachment_id: UUID
    status: Literal["ok"]
    download_url: str = Field(min_length=1, repr=False)
    url_expires_at: datetime
    filename: str
    content_type: str = Field(min_length=1)
    size_bytes: int = Field(ge=0, strict=True)


class FailedAttachment(BaseModel):
    """백엔드가 전달한 파일별 실패 원인과 복구 지침을 보존한다."""

    model_config = ConfigDict(frozen=True, extra="ignore")
    attachment_id: UUID
    status: Literal["error"]
    code: str = Field(min_length=1)
    message: str
    recovery: Literal["stop", "retry"]


AttachmentResult = Annotated[ResolvedAttachment | FailedAttachment, Field(discriminator="status")]


class ResolveAttachmentsResult(BaseModel):
    """파일 결과를 백엔드가 반환한 첨부 순서 그대로 보존한다."""

    model_config = ConfigDict(frozen=True, extra="ignore")
    files: tuple[AttachmentResult, ...] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def validate_ids(self) -> "ResolveAttachmentsResult":
        ids = [item.attachment_id for item in self.files]
        if len(ids) != len(set(ids)):
            raise ValueError("중복된 첨부 ID가 있습니다.")
        return self


class AttachmentResolveError(MainServerError):
    """요청 전체의 HTTP 오류와 백엔드 복구 지침을 전달한다."""

    def __init__(self, status_code: int, code: str | None, recovery: str | None) -> None:
        self.code = code
        self.recovery = recovery
        super().__init__(status_code, "첨부파일 조회 요청에 실패했습니다.")


class AttachmentResolveClient:
    """인증된 공통 HTTP 연결로 요청에 연결된 첨부를 조회한다."""

    def __init__(self, *, request: HttpRequest | None = None) -> None:
        self._request = request

    async def resolve(self, *, user_id: str, request_id: str) -> ResolveAttachmentsResult:
        """요청 단위로 조회하며 자동 재시도나 URL 로깅은 하지 않는다."""
        user_id = TypeAdapter(BigintId).validate_python(user_id)
        request_id = str(UUID(request_id))
        request = self._request or get_http_client().request
        response = await request(
            "POST", RESOLVE_PATH, json={"user_id": user_id, "request_id": request_id}
        )
        try:
            body = response.json()
        except ValueError:
            raise MainServerError(
                response.status_code, "첨부 조회 응답이 JSON이 아닙니다."
            ) from None

        if not response.is_success or (isinstance(body, dict) and body.get("isSuccess") is False):
            error = body.get("error", body) if isinstance(body, dict) else {}
            if not isinstance(error, dict):
                error = {}
            details = error.get("details")
            recovery = (
                details.get("recovery") if isinstance(details, dict) else error.get("recovery")
            )
            code = error.get("errorCode") or error.get("code")
            raise AttachmentResolveError(
                response.status_code,
                code if isinstance(code, str) else None,
                recovery if recovery in ("stop", "retry") else None,
            )

        if isinstance(body, dict) and "isSuccess" in body:
            if body["isSuccess"] is not True:
                raise MainServerError(
                    response.status_code, "첨부 조회 응답 형식이 올바르지 않습니다."
                )
            body = body.get("result")
        try:
            return ResolveAttachmentsResult.model_validate(body)
        except ValidationError:
            # 원본 응답에 서명 URL이 있으므로 검증 오류 내용을 전파하지 않는다.
            raise MainServerError(
                response.status_code, "첨부 조회 응답 형식이 올바르지 않습니다."
            ) from None
