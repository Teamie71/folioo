"""프로그램 설명: 첨부 원본 다운로드 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 다운로드·서명 URL 갱신(실측 만료 400·임박 선갱신)·실패 및 자원 정리 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 임시 파일·URL 갱신 오류 변환과 다운로드 기한 검증 [FO-248] |
| 2026.12.21 | 최진혁 | 100MB 초과 파일은 요청 없이 거절 [FO-252] |
"""

import asyncio
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest

from features.experience_agent.integrations.files.attachments import (
    AttachmentResolveError,
    FailedAttachment,
    ResolveAttachmentsResult,
    ResolvedAttachment,
)
from features.experience_agent.integrations.files.download import (
    AttachmentDownloader,
    AttachmentDownloadError,
    AttachmentFileError,
)

NOW = datetime(2026, 12, 17, tzinfo=UTC)
FILE_ID = "550e8400-e29b-41d4-a716-446655440000"
URL = "https://storage.googleapis.com/bucket/file?signature=secret"


def file(**kwargs: Any) -> ResolvedAttachment:
    return ResolvedAttachment.model_validate(
        {
            "attachment_id": FILE_ID,
            "status": "ok",
            "download_url": URL,
            "url_expires_at": NOW + timedelta(minutes=5),
            "filename": "a.md",
            "content_type": "text/markdown",
            "size_bytes": 4,
            **kwargs,
        }
    )


class Resolver:
    def __init__(self, result: ResolvedAttachment | FailedAttachment) -> None:
        self.result = result
        self.calls: list[dict[str, Any]] = []

    async def resolve(self, **kwargs: Any) -> ResolveAttachmentsResult:
        self.calls.append(kwargs)
        return ResolveAttachmentsResult(files=(self.result,))


@pytest.mark.asyncio
async def test_download_streams_without_api_key_and_closes_file(
    caplog: pytest.LogCaptureFixture,
) -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("x-api-key") is None
        assert request.headers["accept-encoding"] == "identity"
        return httpx.Response(200, content=b"test")

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    async with downloader.download(user_id="123", request_id="request", attachment=file()) as (
        metadata,
        output,
    ):
        assert metadata.attachment_id == file().attachment_id
        assert output.read() == b"test"
    assert output.closed
    assert "signature=secret" not in caplog.text


@pytest.mark.parametrize(
    "remaining,rejected",
    [
        (timedelta(seconds=-1), None),  # 이미 만료
        (timedelta(seconds=30), None),  # 만료 임박: 요청 중 만료될 수 있어 미리 갱신
        (timedelta(minutes=5), 400),  # 시계 차이로 GCS가 먼저 만료 판단(실측 ExpiredToken)
        (timedelta(minutes=5), 403),  # 서명 거절
    ],
)
@pytest.mark.asyncio
async def test_expired_or_rejected_url_refreshes_once(
    remaining: timedelta, rejected: int | None
) -> None:
    calls: list[str] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        status = rejected if rejected and len(calls) == 1 else 200
        return httpx.Response(status, content=b"test")

    updated = file(download_url=URL + "new")
    resolver = Resolver(updated)
    initial = file(url_expires_at=NOW + remaining)
    expired = rejected is None
    downloader = AttachmentDownloader(
        resolver, transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    async with downloader.download(user_id="123", request_id="request", attachment=initial) as (
        metadata,
        output,
    ):
        assert output.read() == b"test" and metadata == updated
    assert resolver.calls == [{"user_id": "123", "request_id": "request"}]
    assert calls == ([updated.download_url] if expired else [URL, updated.download_url])


@pytest.mark.asyncio
async def test_refresh_preserves_file_error() -> None:
    failed = FailedAttachment(
        attachment_id=FILE_ID,
        status="error",
        code="ATTACHMENT4101",
        message="삭제",
        recovery="stop",
    )
    downloader = AttachmentDownloader(Resolver(failed), clock=lambda: NOW)
    with pytest.raises(AttachmentFileError) as exc:
        async with downloader.download(
            user_id="123", request_id="request", attachment=file(url_expires_at=NOW)
        ):
            pytest.fail()
    assert exc.value.result.recovery == "stop"


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://storage.googleapis.com/file",
        "https://evil.example/file",
        "https://storage.googleapis.com.evil.example/file",
        "https://user@storage.googleapis.com/file",
        "https://storage.googleapis.com:444/file",
    ],
)
@pytest.mark.asyncio
async def test_untrusted_url_is_rejected(bad_url: str) -> None:
    downloader = AttachmentDownloader(Resolver(file()), clock=lambda: NOW)
    with pytest.raises(AttachmentDownloadError, match="invalid_url"):
        async with downloader.download(
            user_id="123", request_id="request", attachment=file(download_url=bad_url)
        ):
            pytest.fail()


@pytest.mark.asyncio
async def test_file_over_100mb_is_refused_without_downloading() -> None:
    from features.experience_agent.integrations.files.attachments import ATTACHMENT_MAX_BYTES

    async def handler(request: httpx.Request) -> httpx.Response:
        pytest.fail("100MB를 넘는 파일은 내려받지 않아야 한다")

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    big = file(size_bytes=ATTACHMENT_MAX_BYTES + 1)
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(user_id="123", request_id="request", attachment=big):
            pytest.fail()
    assert exc.value.code == "file_too_large" and exc.value.retryable is False


@pytest.mark.parametrize(
    "status,content,expected",
    [
        (200, b"abc", "size_mismatch"),
        (200, b"abcde", "size_mismatch"),
        (302, b"", "http_error"),
        (500, b"", "http_error"),
    ],
)
@pytest.mark.asyncio
async def test_errors_do_not_expose_url(status: int, content: bytes, expected: str) -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status, content=content, headers={"location": "https://evil.example"})

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(user_id="123", request_id="request", attachment=file()):
            pytest.fail()
    assert exc.value.code == expected and "signature=secret" not in str(exc.value)


@pytest.mark.asyncio
async def test_url_with_time_left_is_used_without_refresh() -> None:
    """여유가 있는 URL은 그대로 쓴다. 갱신은 만료 임박·거절 때만 한다."""

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"test")

    resolver = Resolver(file())
    downloader = AttachmentDownloader(
        resolver, transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    initial = file(url_expires_at=NOW + timedelta(seconds=31))
    async with downloader.download(user_id="123", request_id="request", attachment=initial) as (
        metadata,
        output,
    ):
        assert output.read() == b"test" and metadata == initial
    assert resolver.calls == []


@pytest.mark.parametrize("status", [400, 403])
@pytest.mark.asyncio
async def test_repeated_rejection_refreshes_only_once(status: int) -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status)

    resolver = Resolver(file())
    downloader = AttachmentDownloader(
        resolver, transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(user_id="123", request_id="request", attachment=file()):
            pytest.fail()
    assert exc.value.status_code == status and len(resolver.calls) == 1


@pytest.mark.asyncio
async def test_streamed_chunks_and_response_are_closed() -> None:
    class Stream(httpx.AsyncByteStream):
        closed = False

        async def __aiter__(self) -> AsyncIterator[bytes]:
            yield b"te"
            yield b"st"

        async def aclose(self) -> None:
            self.closed = True

    stream = Stream()

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, stream=stream)

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    async with downloader.download(user_id="123", request_id="request", attachment=file()) as (
        _,
        output,
    ):
        assert output.read() == b"test"
        assert stream.closed


@pytest.mark.asyncio
async def test_network_error_sanitizes_url() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(f"failed: {request.url}", request=request)

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(user_id="123", request_id="request", attachment=file()):
            pytest.fail()
    assert exc.value.code == "network_error" and "signature=secret" not in str(exc.value)


@pytest.mark.parametrize("trigger", ["expiring", "status_400"])
@pytest.mark.parametrize(
    "error,expected_code,expected_retryable",
    [
        (AttachmentResolveError(404, "ATTACHMENT4041", "stop"), "ATTACHMENT4041", False),
        (AttachmentResolveError(503, "BACKEND503", "retry"), "BACKEND503", True),
        (httpx.ReadTimeout("timeout"), "resolve_failed", True),
    ],
)
@pytest.mark.asyncio
async def test_refresh_maps_resolve_and_transient_errors(
    trigger: str, error: Exception, expected_code: str, expected_retryable: bool
) -> None:
    """만료 임박·거절 후 URL 갱신 오류도 최초 resolve와 같은 복구 규칙으로 변환한다."""

    class FailingResolver:
        async def resolve(self, **kwargs: str) -> ResolveAttachmentsResult:
            raise error

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(400)

    initial = file(url_expires_at=NOW if trigger == "expiring" else NOW + timedelta(minutes=5))
    downloader = AttachmentDownloader(
        FailingResolver(), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(user_id="123", request_id="request", attachment=initial):
            pytest.fail()
    assert (exc.value.code, exc.value.retryable) == (expected_code, expected_retryable)


@pytest.mark.parametrize("fail_at", ["open", "write", "seek", "close"])
@pytest.mark.asyncio
async def test_temp_file_io_errors_become_download_error(
    monkeypatch: pytest.MonkeyPatch, fail_at: str
) -> None:
    """다운로더가 소유한 임시 파일 작업의 OSError는 파일별 다운로드 오류로 변환한다."""
    import tempfile as tempfile_module

    class BrokenTempFile:
        def write(self, data: bytes) -> int:
            if fail_at == "write":
                raise OSError("disk full")
            return len(data)

        def seek(self, offset: int) -> int:
            if fail_at == "seek":
                raise OSError("flush failed")
            return offset

        def close(self) -> None:
            if fail_at == "close":
                raise OSError("close failed")

    def fake_temp(*args: object, **kwargs: object) -> BrokenTempFile:
        if fail_at == "open":
            raise OSError("no space")
        return BrokenTempFile()

    monkeypatch.setattr(tempfile_module, "TemporaryFile", fake_temp)

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"test")

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(user_id="123", request_id="request", attachment=file()):
            pass
    assert exc.value.code == "temp_file_error"


@pytest.mark.asyncio
async def test_temp_file_close_error_does_not_mask_caller_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """yield 이후 호출자 본문의 OSError는 다운로드 오류로 바뀌지 않는다."""
    import tempfile as tempfile_module

    class CloseBrokenTempFile:
        def write(self, data: bytes) -> int:
            return len(data)

        def seek(self, offset: int) -> int:
            return offset

        def close(self) -> None:
            raise OSError("close failed")

    monkeypatch.setattr(tempfile_module, "TemporaryFile", lambda *a, **kw: CloseBrokenTempFile())

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"test")

    downloader = AttachmentDownloader(
        Resolver(file()), transport=httpx.MockTransport(handler), clock=lambda: NOW
    )
    with pytest.raises(OSError, match="caller boom"):
        async with downloader.download(user_id="123", request_id="request", attachment=file()):
            raise OSError("caller boom")


@pytest.mark.asyncio
async def test_download_enforces_total_elapsed_timeout() -> None:
    """느린 청크가 계속 도착해도 전체 다운로드 경과 시간 상한을 넘으면 오류를 반환한다."""

    class SlowStream(httpx.AsyncByteStream):
        closed = False

        async def __aiter__(self) -> AsyncIterator[bytes]:
            for _ in range(10):
                await asyncio.sleep(0.03)
                yield b"a"

        async def aclose(self) -> None:
            self.closed = True

    stream = SlowStream()

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, stream=stream)

    downloader = AttachmentDownloader(
        Resolver(file(size_bytes=10)),
        transport=httpx.MockTransport(handler),
        clock=lambda: NOW,
        timeout_seconds=0.08,
    )
    with pytest.raises(AttachmentDownloadError) as exc:
        async with downloader.download(
            user_id="123", request_id="request", attachment=file(size_bytes=10)
        ):
            pytest.fail()
    assert (exc.value.code, exc.value.retryable) == ("download_timeout", True)
    assert stream.closed
