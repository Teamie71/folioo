"""프로그램 설명: 로컬 데모의 메인 서버 첨부 업로드와 턴 연결

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 사용자 인증 업로드·저장소 PUT·완료 확인·턴 티켓 연결 [FO-253] |
"""

import logging
from collections.abc import AsyncIterator
from pathlib import PurePath
from urllib.parse import urlsplit
from uuid import UUID

import httpx
from fastapi import UploadFile

from features.experience_agent.integrations.files.attachments import ATTACHMENT_MAX_BYTES

_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".txt": "text/plain",
    ".md": "text/markdown",
}
_FORBIDDEN_HEADERS = {"authorization", "cookie", "proxy-authorization", "host"}


class _SignedUrlFilter(logging.Filter):
    """httpx 요청 로그에 GCS 서명 URL이 남지 않도록 한다."""

    def filter(self, record: logging.LogRecord) -> bool:
        return "x-goog-signature=" not in record.getMessage().lower()


_httpx_logger = logging.getLogger("httpx")
if not any(isinstance(item, _SignedUrlFilter) for item in _httpx_logger.filters):
    _httpx_logger.addFilter(_SignedUrlFilter())


def _result(response: httpx.Response) -> dict:
    """서명 URL과 서버 응답 본문을 예외나 로그에 포함하지 않는다."""
    if not response.is_success:
        raise ValueError("첨부 요청이 거절됐습니다. 로그인과 파일 상태를 확인해 주세요.")
    try:
        body = response.json()
        result = (
            body.get("result") if isinstance(body, dict) and body.get("isSuccess") is True else None
        )
    except ValueError:
        result = None
    if not isinstance(result, dict):
        raise ValueError("첨부 요청 응답을 확인하지 못했습니다.")
    return result


def _upload_url(url: object) -> str:
    if not isinstance(url, str):
        raise ValueError("업로드 주소를 확인하지 못했습니다.")
    parsed = urlsplit(url)
    host = (parsed.hostname or "").lower()
    if (
        parsed.scheme != "https"
        or parsed.username is not None
        or parsed.password is not None
        or parsed.port not in (None, 443)
        or not (host == "storage.googleapis.com" or host.endswith(".storage.googleapis.com"))
    ):
        raise ValueError("안전하지 않은 업로드 주소입니다.")
    return url


async def upload_attachment(
    client: httpx.AsyncClient, *, base_url: str, token: str, file: UploadFile
) -> dict[str, str | int]:
    """발급된 주소에 파일을 전송하고 READY 확인 결과만 반환한다."""
    name = PurePath(file.filename or "").name
    mime = _TYPES.get(PurePath(name).suffix.lower())
    size = file.size
    if not name or len(name) > 255 or mime is None:
        raise ValueError("PDF, PNG, JPG, DOCX, PPTX, TXT, MD 파일만 첨부할 수 있습니다.")
    if size is None or size < 1 or size > ATTACHMENT_MAX_BYTES:
        raise ValueError("빈 파일은 첨부할 수 없으며 파일당 최대 100MB입니다.")
    auth = {"Authorization": f"Bearer {token}"}
    try:
        issued = _result(
            await client.post(
                f"{base_url}/attachments",
                headers=auth,
                json={"filename": name, "content_type": mime, "size_bytes": size},
            )
        )
        attachment_id = str(UUID(str(issued.get("attachment_id", ""))))
        url = _upload_url(issued.get("upload_url"))
        if issued.get("method") != "PUT" or not isinstance(issued.get("headers"), dict):
            raise ValueError("업로드 설정을 확인하지 못했습니다.")
        headers = issued["headers"]
        if any(
            not isinstance(k, str) or not isinstance(v, str) or k.lower() in _FORBIDDEN_HEADERS
            for k, v in headers.items()
        ):
            raise ValueError("업로드 헤더를 확인하지 못했습니다.")
        headers = {**headers, "Content-Length": str(size)}

        async def chunks() -> AsyncIterator[bytes]:
            while chunk := await file.read(1024 * 1024):
                yield chunk

        # PUT 응답이 유실되거나 412이면 complete가 실제 업로드 여부를 판단한다.
        try:
            uploaded = await client.put(url, headers=headers, content=chunks())
            if not uploaded.is_success and uploaded.status_code != 412:
                raise ValueError("파일 업로드에 실패했습니다. 다시 시도해 주세요.")
        except httpx.RequestError:
            pass
        ready = _result(
            await client.post(f"{base_url}/attachments/{attachment_id}/complete", headers=auth)
        )
        if str(ready.get("attachment_id")) != attachment_id or ready.get("status") != "READY":
            raise ValueError("파일 업로드 완료를 확인하지 못했습니다.")
        return {
            "attachment_id": attachment_id,
            "filename": name,
            "content_type": mime,
            "size_bytes": size,
        }
    except (httpx.HTTPError, TypeError, KeyError):
        raise ValueError("첨부 처리에 실패했습니다. 다시 시도해 주세요.") from None


async def issue_attachment_ticket(
    client: httpx.AsyncClient,
    *,
    base_url: str,
    token: str,
    activity_id: str,
    request_id: str,
    session_id: str,
    attachment_ids: list[str],
) -> None:
    """메인 서버가 인증한 사용자·활동·첨부 순서로 요청 연결을 확정한다."""
    try:
        result = _result(
            await client.post(
                f"{base_url}/api/v1/experience-map/ticket",
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "block_id": activity_id,
                    "request_id": request_id,
                    "attachment_ids": attachment_ids,
                },
            )
        )
        if (
            str(result.get("session_id")) != session_id
            or str(result.get("request_id")) != request_id
            or result.get("attachment_ids") != attachment_ids
        ):
            raise ValueError("첨부 요청의 활동·세션·파일 연결이 일치하지 않습니다.")
    except httpx.HTTPError:
        raise ValueError("첨부 요청을 연결하지 못했습니다. 다시 시도해 주세요.") from None
