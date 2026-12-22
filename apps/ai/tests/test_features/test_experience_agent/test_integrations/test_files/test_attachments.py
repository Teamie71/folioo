"""프로그램 설명: 첨부파일 resolve API 계약 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 요청·순서·오류·민감 URL 보호 검증 [FO-248] |
"""

import httpx
import pytest

from common.http_client import MainServerError
from features.experience_agent.integrations.files.attachments import (
    RESOLVE_PATH,
    AttachmentResolveClient,
    AttachmentResolveError,
    FailedAttachment,
    ResolvedAttachment,
)

RID = "550e8400-e29b-41d4-a716-446655440000"
IDS = [f"550e8400-e29b-41d4-a716-{n:012d}" for n in range(1, 7)]
URL = "https://storage.example/file?signature=secret-signature"


def ok(index=0):
    return {
        "attachment_id": IDS[index],
        "status": "ok",
        "download_url": URL,
        "url_expires_at": "2026-12-17T00:05:00Z",
        "filename": "파일.md",
        "content_type": "text/markdown",
        "size_bytes": 123,
    }


def fail(index, code, recovery):
    return {
        "attachment_id": IDS[index],
        "status": "error",
        "code": code,
        "message": "파일 조회 실패",
        "recovery": recovery,
    }


def response(status, body):
    return httpx.Response(status, json=body, request=httpx.Request("POST", "https://main"))


@pytest.mark.asyncio
async def test_resolve_preserves_order_mixed_results_and_exact_request():
    calls = []
    files = [
        ok(),
        fail(1, "ATTACHMENT4101", "stop"),
        fail(2, "ATTACHMENT4091", "stop"),
        fail(3, "ATTACHMENT502", "retry"),
        ok(4),
    ]

    async def request(method, path, **kwargs):
        calls.append((method, path, kwargs))
        return response(200, {"isSuccess": True, "error": None, "result": {"files": files}})

    result = await AttachmentResolveClient(request=request).resolve(user_id="123", request_id=RID)
    assert calls == [("POST", RESOLVE_PATH, {"json": {"user_id": "123", "request_id": RID}})]
    assert [str(f.attachment_id) for f in result.files] == IDS[:5]
    assert isinstance(result.files[0], ResolvedAttachment)
    assert result.files[0].download_url == URL
    assert isinstance(result.files[3], FailedAttachment) and result.files[3].recovery == "retry"
    assert "secret-signature" not in repr(result)


@pytest.mark.asyncio
async def test_no_attachments_preserves_404_code_and_recovery():
    async def request(*args, **kwargs):
        return response(
            404,
            {
                "isSuccess": False,
                "error": {
                    "errorCode": "ATTACHMENT4041",
                    "reason": "없음",
                    "details": {"recovery": "stop"},
                },
                "result": None,
            },
        )

    with pytest.raises(AttachmentResolveError) as exc:
        await AttachmentResolveClient(request=request).resolve(user_id="123", request_id=RID)
    assert (exc.value.status_code, exc.value.code, exc.value.recovery) == (
        404,
        "ATTACHMENT4041",
        "stop",
    )


@pytest.mark.parametrize(
    "files",
    [
        [],
        [ok()] * 2,
        [ok(i) for i in range(6)],
        [{**ok(), "size_bytes": -1}],
        [{**ok(), "status": "unknown"}],
        [{**ok(), "url_expires_at": "invalid"}],
    ],
)
@pytest.mark.asyncio
async def test_invalid_success_response_is_rejected_without_leaking_url(files):
    async def request(*args, **kwargs):
        return response(200, {"files": files})

    with pytest.raises(MainServerError) as exc:
        await AttachmentResolveClient(request=request).resolve(user_id="123", request_id=RID)
    assert "secret-signature" not in str(exc.value)


@pytest.mark.asyncio
async def test_timeout_propagates_without_retry():
    calls = 0

    async def request(*args, **kwargs):
        nonlocal calls
        calls += 1
        raise httpx.ReadTimeout("timeout")

    with pytest.raises(httpx.ReadTimeout):
        await AttachmentResolveClient(request=request).resolve(user_id="123", request_id=RID)
    assert calls == 1


@pytest.mark.asyncio
async def test_http_failure_keeps_code_without_disclosing_body():
    async def request(*args, **kwargs):
        return response(
            503,
            {"error": {"errorCode": "TEMPORARY", "reason": URL, "details": {"recovery": "retry"}}},
        )

    with pytest.raises(AttachmentResolveError) as exc:
        await AttachmentResolveClient(request=request).resolve(user_id="123", request_id=RID)
    assert (exc.value.status_code, exc.value.code, exc.value.recovery) == (
        503,
        "TEMPORARY",
        "retry",
    )
    assert "secret-signature" not in str(exc.value)


@pytest.mark.asyncio
async def test_bad_json_is_reported_without_disclosing_body():
    async def request(*args, **kwargs):
        return httpx.Response(200, text=URL, request=httpx.Request("POST", "https://main"))

    with pytest.raises(MainServerError) as exc:
        await AttachmentResolveClient(request=request).resolve(user_id="123", request_id=RID)
    assert "secret-signature" not in str(exc.value)


@pytest.mark.asyncio
async def test_shared_http_client_sends_internal_key(monkeypatch):
    import common.http_client.client as shared

    calls = []

    async def handler(request):
        calls.append(request)
        return response(200, {"isSuccess": True, "result": {"files": [ok()]}})

    async with httpx.AsyncClient(
        base_url="https://main",
        headers={"X-API-Key": "test-key"},
        transport=httpx.MockTransport(handler),
    ) as http:
        monkeypatch.setattr(shared, "_client", http)
        await AttachmentResolveClient().resolve(user_id="123", request_id=RID)
    assert calls[0].headers["X-API-Key"] == "test-key"
    assert calls[0].url.path == RESOLVE_PATH
