"""프로그램 설명: 로컬 데모 첨부 업로드와 채팅 연결 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 업로드·인증·첨부 티켓·턴 연결과 실패 사례 검증 [FO-253] |
"""

import io
import json
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest
from fastapi import UploadFile

from features.experience_agent.studio import StudioSettings
from scripts.experience_map.demo.attachments import issue_attachment_ticket, upload_attachment
from scripts.experience_map.demo.runtime_bridge import DemoRuntimeBridge


def wrap(result):
    return {"isSuccess": True, "result": result}


def file(name="테스트.md", data=b"test"):
    return UploadFile(io.BytesIO(data), filename=name, size=len(data))


@pytest.mark.asyncio
async def test_upload_sequence_sends_token_only_to_main_server_and_completes():
    """로그인 토큰은 저장소에 보내지 않고 파일 완성 후 READY만 반환한다."""
    attachment_id = str(uuid4())
    seen = []

    async def respond(request):
        seen.append((request.method, request.url.host, request.url.path))
        if request.url.path == "/attachments":
            assert request.headers["authorization"] == "Bearer test-token"
            assert b"text/markdown" in request.content
            return httpx.Response(
                201,
                json=wrap(
                    {
                        "attachment_id": attachment_id,
                        "upload_url": "https://storage.googleapis.com/bucket/key?X-Goog-Signature=secret",
                        "method": "PUT",
                        "headers": {"Content-Type": "text/markdown"},
                    }
                ),
            )
        if request.method == "PUT":
            assert "authorization" not in request.headers and "cookie" not in request.headers
            assert await request.aread() == b"test"
            return httpx.Response(200)
        assert request.headers["authorization"] == "Bearer test-token"
        return httpx.Response(200, json=wrap({"attachment_id": attachment_id, "status": "READY"}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        result = await upload_attachment(
            client, base_url="https://main.test", token="test-token", file=file()
        )
    assert result == {
        "attachment_id": attachment_id,
        "filename": "테스트.md",
        "content_type": "text/markdown",
        "size_bytes": 4,
    }
    assert seen == [
        ("POST", "main.test", "/attachments"),
        ("PUT", "storage.googleapis.com", "/bucket/key"),
        ("POST", "main.test", f"/attachments/{attachment_id}/complete"),
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "url",
    [
        "http://storage.googleapis.com/key",
        "https://evil.test/key",
        "https://storage.googleapis.com.evil.test/key",
    ],
)
async def test_upload_rejects_untrusted_storage_url(url):
    async def respond(request):
        return httpx.Response(
            200,
            json=wrap(
                {"attachment_id": str(uuid4()), "upload_url": url, "method": "PUT", "headers": {}}
            ),
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        with pytest.raises(ValueError, match="업로드 주소"):
            await upload_attachment(
                client, base_url="https://main.test", token="token", file=file()
            )


@pytest.mark.asyncio
@pytest.mark.parametrize("name,data", [("bad.exe", b"data"), ("empty.txt", b"")])
async def test_upload_rejects_unsupported_or_empty_file_without_network(name, data):
    async def respond(request):
        pytest.fail("검증 전에 네트워크 요청을 보내면 안 됩니다")

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        with pytest.raises(ValueError):
            await upload_attachment(
                client, base_url="https://main.test", token="token", file=file(name, data)
            )


@pytest.mark.asyncio
async def test_ticket_binds_order_and_rejects_mismatched_session():
    """티켓 응답의 세션·요청·파일 순서가 다르면 실행하지 않는다."""
    ids, rid, sid = [str(uuid4()), str(uuid4())], str(uuid4()), str(uuid4())

    async def respond(request):
        assert request.headers["authorization"] == "Bearer token"
        assert json.loads(request.content)["attachment_ids"] == ids
        return httpx.Response(
            200,
            json=wrap(
                {"request_id": rid, "session_id": sid, "attachment_ids": list(reversed(ids))}
            ),
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        with pytest.raises(ValueError, match="일치하지"):
            await issue_attachment_ticket(
                client,
                base_url="https://main.test",
                token="token",
                activity_id="2",
                request_id=rid,
                session_id=sid,
                attachment_ids=ids,
            )


@pytest.mark.asyncio
async def test_stream_chat_uses_ticket_bound_files_and_preserves_order(monkeypatch):
    """메인 서버가 연결한 첨부만 원래 순서대로 실제 턴 입력에 전달한다."""
    from features.experience_agent.storage.turns import TurnAttachment
    from scripts.experience_map.demo import runtime_bridge as module

    ids, sid = [str(uuid4()), str(uuid4())], str(uuid4())
    seen = []

    async def activity(*args):
        return None

    async def session(*args):
        return SimpleNamespace(session_id=sid)

    async def ticket(client, **kwargs):
        assert kwargs["attachment_ids"] == ids and kwargs["session_id"] == sid
        seen.append("ticket")

    class Service:
        def __init__(self, **kwargs):
            pass

        async def _resolve_attachments(self, uid, rid, attachment_ids):
            assert uid == "1" and list(attachment_ids) == ids
            seen.append("resolve")
            return tuple(
                TurnAttachment(
                    attachment_id=item, filename=f"{index}.txt", content_type="text/plain"
                )
                for index, item in enumerate(ids)
            )

    async def run(turn, **kwargs):
        assert [str(item.attachment_id) for item in turn.attachments] == ids
        assert turn.user_message is None
        seen.append("run")
        return object()

    runtime = SimpleNamespace(
        map_reader=SimpleNamespace(get_current_activity=activity),
        repository=SimpleNamespace(sessions=SimpleNamespace(get_or_create_session=session)),
        graph=SimpleNamespace(with_config=lambda **kwargs: None),
        run=run,
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setenv("MAIN_BACKEND_URL", "https://main.test")
    monkeypatch.setenv("DEMO_MAIN_ACCESS_TOKEN", "token")
    monkeypatch.setattr(bridge, "_build_runtime", lambda **kwargs: runtime)
    monkeypatch.setattr(module, "issue_attachment_ticket", ticket)
    monkeypatch.setattr(module, "ExperienceMapService", Service)

    async def serialize(*args):
        return {"status": "completed"}

    monkeypatch.setattr(bridge, "_serialize_result", serialize)
    events = [
        event
        async for event in bridge.stream_chat(
            user_id="1", activity_id="2", user_message=None, attachment_ids=ids
        )
    ]
    assert [event["event"] for event in events] == ["started", "result"]
    assert seen == ["ticket", "resolve", "run"]


@pytest.mark.asyncio
@pytest.mark.parametrize("same_owner", [True, False])
async def test_upload_checks_login_owner_before_creating_file(monkeypatch, same_owner):
    """로그인 계정과 선택한 사용자가 다르면 업로드 API를 호출하지 않는다."""
    from scripts.experience_map.demo import runtime_bridge as module

    calls = []
    attachment_id = str(uuid4())

    class Pool:
        async def fetchrow(self, *args):
            return {"id": 10}

    async def respond(request):
        calls.append((request.method, request.url.path))
        if request.url.path == "/experience-map":
            return httpx.Response(
                200,
                json=wrap(
                    {"roots": [{"id": "10" if same_owner else "11", "kind": "GROUP_UNCATEGORIZED"}]}
                ),
            )
        if request.url.path == "/attachments":
            return httpx.Response(
                200,
                json=wrap(
                    {
                        "attachment_id": attachment_id,
                        "upload_url": "https://storage.googleapis.com/bucket/key?X-Goog-Signature=secret",
                        "method": "PUT",
                        "headers": {"Content-Type": "text/plain"},
                    }
                ),
            )
        if request.method == "PUT":
            await request.aread()
            return httpx.Response(200)
        return httpx.Response(200, json=wrap({"attachment_id": attachment_id, "status": "READY"}))

    original_client = httpx.AsyncClient
    monkeypatch.setattr(
        module.httpx,
        "AsyncClient",
        lambda **kwargs: original_client(transport=httpx.MockTransport(respond)),
    )
    monkeypatch.setenv("MAIN_BACKEND_URL", "https://main.test")
    monkeypatch.setenv("MAIN_BACKEND_API_KEY", "internal")
    monkeypatch.setenv("DEMO_MAIN_ACCESS_TOKEN", "token")
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_require_pools", lambda: (Pool(), None))
    if same_owner:
        result = await bridge.upload_file("98", file("test.txt"))
        assert result["attachment_id"] == attachment_id
        assert len(calls) == 4
    else:
        with pytest.raises(ValueError, match="일치하지"):
            await bridge.upload_file("98", file("test.txt"))
        assert calls == [("GET", "/experience-map")]


@pytest.mark.asyncio
@pytest.mark.parametrize("put_outcome", [412, "lost"])
async def test_upload_checks_completion_after_ambiguous_put(put_outcome):
    """412나 응답 유실에서는 재업로드하지 않고 메인 서버 완료 확인을 사용한다."""
    attachment_id = str(uuid4())
    calls = []

    async def respond(request):
        calls.append(request.method)
        if request.url.path == "/attachments":
            return httpx.Response(
                200,
                json=wrap(
                    {
                        "attachment_id": attachment_id,
                        "upload_url": "https://storage.googleapis.com/b/k?X-Goog-Signature=test",
                        "method": "PUT",
                        "headers": {},
                    }
                ),
            )
        if request.method == "PUT":
            if put_outcome == "lost":
                raise httpx.ReadTimeout("response lost", request=request)
            return httpx.Response(412)
        return httpx.Response(200, json=wrap({"attachment_id": attachment_id, "status": "READY"}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        result = await upload_attachment(
            client, base_url="https://main.test", token="token", file=file()
        )
    assert result["attachment_id"] == attachment_id
    assert calls == ["POST", "PUT", "POST"]


def test_signed_url_never_appears_in_httpx_log():
    """서명값이 포함된 URL은 httpx 요청 로그에서 제거한다."""
    import logging

    from scripts.experience_map.demo.attachments import _SignedUrlFilter

    record = logging.LogRecord(
        "httpx",
        logging.INFO,
        "",
        1,
        "HTTP Request: %s",
        ("https://storage.googleapis.com/x?X-Goog-Signature=secret",),
        None,
    )
    assert not _SignedUrlFilter().filter(record)
