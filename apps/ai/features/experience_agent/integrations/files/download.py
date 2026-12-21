"""프로그램 설명: 첨부파일 서명 URL 다운로드

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 첨부 원본 스트리밍 다운로드·URL 갱신(만료 400·임박 시 선갱신) [FO-248] |
| 2026.12.18 | 최진혁 | integrations/files 패키지로 이동, 임시 파일·URL 갱신 오류의 파일 단위 실패 변환, 다운로드 전체 120초 기한 [FO-248] |
| 2026.12.21 | 최진혁 | 100MB를 넘는 파일은 내려받지 않음 [FO-252] |
"""

import asyncio
import tempfile
import time
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager, suppress
from datetime import UTC, datetime, timedelta
from typing import BinaryIO
from urllib.parse import urlsplit
from uuid import UUID

import httpx

from features.experience_agent.integrations.files.attachments import (
    ATTACHMENT_MAX_BYTES,
    AttachmentResolveClient,
    AttachmentResolveError,
    FailedAttachment,
    ResolvedAttachment,
)

# 만료 직전 URL은 요청이 GCS에 닿기 전에 만료될 수 있어 미리 새로 받는다.
_REFRESH_MARGIN = timedelta(seconds=30)
# GCS는 만료된 서명 URL에 400(ExpiredToken), 서명 불일치에 403을 반환한다(실측).
_REFRESHABLE_STATUS = frozenset({400, 403})
# 최초 시도·URL 갱신·정리를 포함한 다운로드 전체 경과 시간 상한.
DEFAULT_DOWNLOAD_TIMEOUT_SECONDS = 120.0
_CLEANUP_TIMEOUT_SECONDS = 5.0


class AttachmentDownloadError(Exception):
    """서명 URL과 파일 본문을 제외한 다운로드 실패 정보."""

    def __init__(
        self, code: str, *, status_code: int | None = None, retryable: bool | None = None
    ) -> None:
        self.code = code
        self.status_code = status_code
        self.retryable = retryable
        super().__init__(f"첨부파일 다운로드 실패: {code}")


class AttachmentFileError(AttachmentDownloadError):
    """갱신 과정에서 백엔드가 반환한 개별 파일 실패."""

    def __init__(self, result: FailedAttachment) -> None:
        self.result = result
        super().__init__(result.code)


class AttachmentDownloader:
    """서버가 발급한 GCS URL을 인증 헤더 없이 받아 임시 파일로 전달한다."""

    def __init__(
        self,
        resolver: AttachmentResolveClient,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
        clock: Callable[[], datetime] | None = None,
        timeout_seconds: float = DEFAULT_DOWNLOAD_TIMEOUT_SECONDS,
    ) -> None:
        self._resolver = resolver
        self._transport = transport
        self._clock = clock or (lambda: datetime.now(UTC))
        self._timeout_seconds = timeout_seconds

    @asynccontextmanager
    async def download(
        self, *, user_id: str, request_id: str, attachment: ResolvedAttachment
    ) -> AsyncIterator[tuple[ResolvedAttachment, BinaryIO]]:
        """임시 파일은 호출이 끝나거나 취소돼도 닫히며 만료·거절 시 한 번만 URL을 갱신한다."""
        if attachment.size_bytes > ATTACHMENT_MAX_BYTES:
            # 제한 전에 올라간 파일도 읽지 않는다. 다시 시도해도 같으므로 재시도하지 않는다.
            raise AttachmentDownloadError("file_too_large", retryable=False)
        current = attachment
        refreshed = False
        deadline = time.monotonic() + self._timeout_seconds
        try:
            output = tempfile.TemporaryFile(mode="w+b")
        except OSError:
            raise AttachmentDownloadError("temp_file_error") from None
        closing_error_ok = False
        try:
            while True:
                if current.url_expires_at.tzinfo is None:
                    raise AttachmentDownloadError("invalid_expiry")
                if current.url_expires_at - _REFRESH_MARGIN <= self._clock():
                    if refreshed:
                        raise AttachmentDownloadError("url_expired")
                    current = await self._refresh(
                        user_id, request_id, attachment.attachment_id, deadline
                    )
                    refreshed = True
                    continue
                try:
                    await self._download_once(current, output, deadline)
                    break
                except AttachmentDownloadError as exc:
                    if exc.status_code not in _REFRESHABLE_STATUS or refreshed:
                        raise
                    current = await self._refresh(
                        user_id, request_id, attachment.attachment_id, deadline
                    )
                    refreshed = True
            try:
                output.seek(0)
            except OSError:
                raise AttachmentDownloadError("temp_file_error") from None
            yield current, output
            closing_error_ok = True
        finally:
            try:
                output.close()
            except OSError:
                if closing_error_ok:
                    raise AttachmentDownloadError("temp_file_error") from None

    @staticmethod
    def _remaining(deadline: float) -> float:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise AttachmentDownloadError("download_timeout", retryable=True)
        return remaining

    async def _refresh(
        self, user_id: str, request_id: str, attachment_id: UUID, deadline: float
    ) -> ResolvedAttachment:
        remaining = self._remaining(deadline)
        try:
            result = await asyncio.wait_for(
                self._resolver.resolve(user_id=user_id, request_id=request_id),
                timeout=remaining,
            )
        except TimeoutError:
            raise AttachmentDownloadError("download_timeout", retryable=True) from None
        except AttachmentResolveError as error:
            raise AttachmentDownloadError(
                error.code or "resolve_failed",
                status_code=error.status_code,
                retryable=error.recovery != "stop",
            ) from None
        except Exception:
            raise AttachmentDownloadError("resolve_failed", retryable=True) from None
        for item in result.files:
            if item.attachment_id == attachment_id:
                if isinstance(item, FailedAttachment):
                    raise AttachmentFileError(item)
                return item
        raise AttachmentDownloadError("attachment_missing")

    async def _download_once(
        self, attachment: ResolvedAttachment, output: BinaryIO, deadline: float
    ) -> None:
        try:
            url = urlsplit(attachment.download_url)
            valid = (
                url.scheme == "https"
                and url.hostname == "storage.googleapis.com"
                and url.port in (None, 443)
                and url.username is None
                and url.password is None
                and not url.fragment
            )
        except ValueError:
            valid = False
        if not valid:
            raise AttachmentDownloadError("invalid_url")

        remaining = self._remaining(deadline)
        # AsyncClient의 요청 로그에는 서명 URL이 들어간다. transport를 직접 사용해 남기지 않는다.
        transport = self._transport or httpx.AsyncHTTPTransport(retries=0)
        request = httpx.Request(
            "GET",
            attachment.download_url,
            headers={"Accept-Encoding": "identity"},
            extensions={
                "timeout": {
                    "connect": min(5.0, remaining),
                    "read": min(30.0, remaining),
                    "write": min(5.0, remaining),
                    "pool": min(5.0, remaining),
                }
            },
        )
        response: httpx.Response | None = None
        try:
            response = await asyncio.wait_for(
                transport.handle_async_request(request), timeout=remaining
            )
            if response.status_code != 200:
                raise AttachmentDownloadError("http_error", status_code=response.status_code)
            count = 0
            if response.headers.get("content-encoding", "identity").lower() != "identity":
                raise AttachmentDownloadError("unexpected_encoding")
            chunks = response.aiter_bytes()
            while True:
                step_remaining = self._remaining(deadline)
                try:
                    chunk = await asyncio.wait_for(anext(chunks), timeout=step_remaining)
                except StopAsyncIteration:
                    break
                count += len(chunk)
                if count > attachment.size_bytes:
                    raise AttachmentDownloadError("size_mismatch")
                try:
                    output.write(chunk)
                except OSError:
                    raise AttachmentDownloadError("temp_file_error") from None
            if count != attachment.size_bytes:
                raise AttachmentDownloadError("size_mismatch")
        except TimeoutError:
            raise AttachmentDownloadError("download_timeout", retryable=True) from None
        except httpx.HTTPError:
            raise AttachmentDownloadError("network_error") from None
        finally:
            cleanup_timeout = max(0.05, min(_CLEANUP_TIMEOUT_SECONDS, deadline - time.monotonic()))
            if response is not None:
                with suppress(TimeoutError):
                    await asyncio.wait_for(response.aclose(), timeout=cleanup_timeout)
            if self._transport is None:
                cleanup_timeout = max(
                    0.05, min(_CLEANUP_TIMEOUT_SECONDS, deadline - time.monotonic())
                )
                with suppress(TimeoutError):
                    await asyncio.wait_for(transport.aclose(), timeout=cleanup_timeout)
