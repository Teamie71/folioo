"""프로그램 설명: 채팅·경험 선택 제출 HTTP 스트림과 SSE 전송 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 채팅 스트림 실행·티켓 첨부·스트림 전 JSON 오류·같은 요청 ID 거절, 선택 제출 스트림, 연결 끊김·ping·실행 오류 [FO-252] |
| 2026.12.21 | 최진혁 | 100MB 초과 첨부 접수 거절 [FO-252] |
| 2026.12.21 | 최진혁 | 읽지 못한 첨부를 종료 이벤트·대화 기록에 표시 [FO-252] |
| 2026.12.21 | 최진혁 | 재시도 스트림(성공·이미 반영·저장 기록 확인 실패·거절) [FO-252] |
"""

import asyncio
import json
import time
import uuid
from datetime import UTC, datetime, timedelta

import httpx
import jwt
import pytest
import pytest_asyncio
from fastapi import FastAPI
from langchain_core.messages import AIMessage

from app.api.v1 import experience_map_stream
from app.middleware.experience_map_ticket import ExperienceMapTicketMiddleware
from app.schemas.experience_map import ProcessingStartedEvent
from common.http_client import MainServerError
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.api import service as service_module
from features.experience_agent.api.service import ExperienceMapService
from features.experience_agent.errors import SessionBusyError
from features.experience_agent.integrations.files.attachments import ResolveAttachmentsResult
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from tests.test_features.test_experience_agent.test_agent.test_agent_commit import FakeCommitter
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selection_resume import (
    TWO,
    Organized,
)

SECRET = "experience-map-stream-test-secret-32bytes"
A1 = "11111111-1111-4111-8111-111111111111"
A2 = "22222222-2222-4222-8222-222222222222"


def ticket(user_id, session_id, *, scope="turn", rid=None, aids=None):
    now = int(time.time())
    claims = {
        "sub": user_id,
        "sid": session_id,
        "bid": "200",
        "scope": scope,
        "iat": now,
        "exp": now + 300,
    }
    if scope == "turn":
        claims["rid"] = rid or str(uuid.uuid4())
    if aids:
        claims["aids"] = aids
    return {"Authorization": f"Bearer {jwt.encode(claims, SECRET, algorithm='HS256')}"}


def parse(body: str) -> list[dict]:
    events = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        data = json.loads(lines["data"])
        assert lines["event"] == data["type"]
        events.append(data)
    return events


class Resolver:
    def __init__(self, files=None, error=None):
        self.files = files or []
        self.error = error
        self.calls = []

    async def resolve(self, *, user_id, request_id):
        self.calls.append((user_id, request_id))
        if self.error:
            raise self.error
        return ResolveAttachmentsResult.model_validate({"files": self.files})


def ok(attachment_id, name):
    return {
        "attachment_id": attachment_id,
        "status": "ok",
        "download_url": "https://storage.example/signed",
        "url_expires_at": (datetime.now(UTC) + timedelta(minutes=5)).isoformat(),
        "filename": name,
        "content_type": "text/plain",
        "size_bytes": 10,
    }


@pytest_asyncio.fixture
async def make_client(monkeypatch):
    clients = []

    def make(service):
        monkeypatch.setattr(service_module, "_service", service)
        app = FastAPI()
        from app.api.v1.experience_map import router

        app.include_router(router, prefix="/api/v1")
        app.add_middleware(ExperienceMapTicketMiddleware, secret_provider=lambda: SECRET)
        client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")
        clients.append(client)
        return client

    yield make
    for client in clients:
        await client.aclose()


def service_with(repo, user_id, saver, responses, *, tools=None, resolver=None, committer=None):
    runtime = AgentRuntime(
        repo,
        MemoryMapReader(user_id),
        saver,
        model=ScriptedModel(responses),
        tools=tools or ToolRegistry({}),
        committer=committer,
    )
    return ExperienceMapService(repo, runtime, attachment_resolver=resolver)


async def chat(client, sid, headers, message="안녕", **kwargs):
    return await client.post(
        f"/api/v1/experience-map/sessions/{sid}/chat/stream",
        headers=headers,
        data={"request": json.dumps({"user_message": message, "view": "map"})},
        **kwargs,
    )


@pytest.mark.asyncio
async def test_chat_stream_runs_agent_and_sends_events(open_saver, repo, user_id, make_client):
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    async with open_saver() as (_, saver):
        client = make_client(service_with(repo, user_id, saver, [AIMessage(content="안녕하세요.")]))
        response = await chat(client, sid, ticket(user_id, sid, rid=rid))
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["cache-control"] == "no-cache"
    assert response.headers["x-accel-buffering"] == "no"
    events = parse(response.text)
    assert [e["type"] for e in events] == [
        "processing_started",
        "node_status",
        "node_status",
        "message_complete",
        "processing_complete",
    ]
    assert events[-2]["message"]["ai_response"] == "안녕하세요."
    assert events[-1] == {"type": "processing_complete", "request_id": rid, "status": "completed"}
    row = await repo.requests.get_request(user_id, rid)
    assert row.status == "completed" and row.input_meta["view"] == "map"


@pytest.mark.asyncio
async def test_ticket_attachments_are_resolved_in_ticket_order(
    open_saver, repo, user_id, make_client
):
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    resolver = Resolver([ok(A1, "첫째.txt"), ok(A2, "둘째.txt")])
    async with open_saver() as (_, saver):
        service = service_with(
            repo, user_id, saver, [AIMessage(content="읽었어요.")], resolver=resolver
        )
        response = await chat(
            make_client(service), sid, ticket(user_id, sid, rid=rid, aids=[A2, A1]), ""
        )
    assert response.status_code == 200, response.text
    assert resolver.calls == [(user_id, rid)]
    message = await repo.messages.get_message(user_id, sid, rid)
    assert [a["filename"] for a in message.attachments] == ["둘째.txt", "첫째.txt"]
    assert "download_url" not in json.dumps(message.attachments)


@pytest.mark.asyncio
async def test_unreadable_attachment_is_reported_at_end_and_in_history(
    open_saver, repo, user_id, make_client
):
    from features.experience_agent.integrations.files.failures import record_file_result

    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    resolver = Resolver([ok(A1, "첫째.txt"), ok(A2, "둘째.txt")])
    other = uuid.uuid4()  # 이전 요청의 파일 실패는 이 메시지에 표시하지 않는다.
    async with open_saver() as (_, saver):
        service = service_with(
            repo, user_id, saver, [AIMessage(content="일부만 읽었어요.")], resolver=resolver
        )
        original = service.runtime.run

        async def run(turn, **kwargs):
            # 실행 중 파일 준비 결과: A2는 끝내 실패, A1은 한 번 실패 후 다시 읽기 성공.
            record_file_result(uuid.UUID(A1), failed=True)
            record_file_result(uuid.UUID(A2), failed=True)
            record_file_result(other, failed=True)
            record_file_result(uuid.UUID(A1), failed=False)
            return await original(turn, **kwargs)

        service.runtime.run = run
        client = make_client(service)
        response = await chat(client, sid, ticket(user_id, sid, rid=rid, aids=[A1, A2]), "")
        history = await client.get(
            f"/api/v1/experience-map/sessions/{sid}/messages",
            headers=ticket(user_id, sid, scope="read"),
        )
    events = parse(response.text)
    assert events[-1] == {
        "type": "processing_complete",
        "request_id": rid,
        "status": "completed",
        "failed_attachment_ids": [A2],
    }
    attachments = history.json()["messages"][-1]["attachments"]
    assert [(a["attachment_id"], a["failed"]) for a in attachments] == [(A1, False), (A2, True)]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "case,status,code",
    [
        ("files_part", 422, "invalid_request"),
        ("bad_json", 422, "invalid_request"),
        ("empty", 422, "invalid_request"),
        ("failed_file", 422, "attachment_unavailable"),
        ("storage_hiccup", 503, "attachment_resolve_failed"),
        ("too_large", 422, "attachment_too_large"),
        ("missing_file", 422, "attachment_unavailable"),
        ("main_server_down", 503, "attachment_resolve_failed"),
        ("not_linked", 422, "attachment_unavailable"),
    ],
)
async def test_chat_errors_before_stream_are_json_and_claim_nothing(
    open_saver, repo, user_id, make_client, case, status, code
):
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    aids = None
    resolver = Resolver()
    kwargs = {}
    message = "정리해줘"
    if case == "files_part":
        kwargs["files"] = [("files", ("보고서.txt", b"private", "text/plain"))]
    elif case == "empty":
        message = "  "
    elif case == "failed_file":
        aids = [A1]
        resolver = Resolver(
            [
                {
                    "attachment_id": A1,
                    "status": "error",
                    "code": "ATTACHMENT_EXPIRED",
                    "message": "만료",
                    "recovery": "stop",
                }
            ]
        )
    elif case == "too_large":
        aids = [A1]
        resolver = Resolver([{**ok(A1, "큰 파일.pdf"), "size_bytes": 100 * 1024 * 1024 + 1}])
    elif case == "storage_hiccup":
        aids = [A1]
        resolver = Resolver(
            [
                {
                    "attachment_id": A1,
                    "status": "error",
                    "code": "ATTACHMENT_STORAGE_FAILED",
                    "message": "일시 오류",
                    "recovery": "retry",
                }
            ]
        )
    elif case == "missing_file":
        aids = [A1, A2]
        resolver = Resolver([ok(A1, "a.txt")])
    elif case == "main_server_down":
        aids = [A1]
        resolver = Resolver(error=httpx.ConnectError("down"))
    elif case == "not_linked":
        aids = [A1]
        resolver = Resolver(error=MainServerError(404, "없음"))
    async with open_saver() as (_, saver):
        client = make_client(service_with(repo, user_id, saver, [], resolver=resolver))
        headers = ticket(user_id, sid, rid=rid, aids=aids)
        if case == "bad_json":
            response = await client.post(
                f"/api/v1/experience-map/sessions/{sid}/chat/stream",
                headers=headers,
                data={"request": "{broken"},
            )
        else:
            response = await chat(client, sid, headers, message, **kwargs)
    assert response.status_code == status, response.text
    assert response.headers["content-type"].startswith("application/json")
    assert response.json()["code"] == code
    assert await repo.requests.get_request(user_id, rid) is None


@pytest.mark.asyncio
async def test_same_request_id_with_different_message_is_rejected_before_stream(
    open_saver, repo, user_id, make_client
):
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    async with open_saver() as (_, saver):
        client = make_client(service_with(repo, user_id, saver, [AIMessage(content="네.")]))
        first = await chat(client, sid, ticket(user_id, sid, rid=rid), "첫 메시지")
        again = await chat(client, sid, ticket(user_id, sid, rid=rid), "첫 메시지")
        other = await chat(client, sid, ticket(user_id, sid, rid=rid), "다른 메시지")
    assert parse(first.text)[-1]["status"] == "completed"
    # 같은 입력 재전송은 저장된 결과를 다시 보낸다.
    assert [e["type"] for e in parse(again.text)] == [
        "processing_started",
        "message_complete",
        "processing_complete",
    ]
    assert other.status_code == 409 and other.json()["code"] == "idempotency_key_reused"


@pytest.mark.asyncio
async def test_selection_stream_continues_waiting_request(open_saver, repo, user_id, make_client):
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    candidates = Candidates("결제 오류를 해결했다.", "검수 업무를 자동화했다.")

    async def organize():
        message = await repo.messages.get_message(user_id, sid, rid)
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "organize",
                    "name": "experience_organize",
                    "args": {"instruction": "정리해줘", "source_refs": [f"message:{message.id}"]},
                }
            ],
        )

    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        tools = ToolRegistry(
            {"experience_organize": build_organize_handler(Organized(), candidates)}
        )
        service = service_with(
            repo,
            user_id,
            saver,
            [organize, AIMessage(content="검수 자동화를 정리했어요.")],
            tools=tools,
            committer=committer,
        )
        client = make_client(service)
        waiting = parse((await chat(client, sid, ticket(user_id, sid, rid=rid), TWO)).text)
        choice = waiting[-2]
        assert choice["type"] == "experience_selection_required"
        assert waiting[-1]["status"] == "running"
        read = ticket(user_id, sid, scope="read")
        path = f"/api/v1/experience-map/sessions/{sid}/requests/{rid}/selection/stream"
        bad = await client.post(path, headers=read, json={"selection_id": choice["selection_id"]})
        unknown = await client.post(
            f"/api/v1/experience-map/sessions/{sid}/requests/{uuid.uuid4()}/selection/stream",
            headers=read,
            json={"selection_id": choice["selection_id"], "candidate_ids": ["x"]},
        )
        done = await client.post(
            path,
            headers=read,
            json={
                "selection_id": choice["selection_id"],
                "candidate_ids": [choice["candidates"][1]["candidate_id"]],
            },
        )
    assert bad.status_code == 422 and bad.json()["code"] == "invalid_request"
    assert unknown.status_code == 404 and unknown.json()["code"] == "request_not_found"
    assert done.status_code == 200
    events = parse(done.text)
    assert events[0]["type"] == "processing_started"
    assert events[-1] == {"type": "processing_complete", "request_id": rid, "status": "completed"}
    assert len(committer.sent) == 1


@pytest.mark.asyncio
async def test_chat_while_other_request_runs_is_not_accepted(
    open_saver, repo, user_id, make_client
):
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    other = str(uuid.uuid4())
    await repo.requests.claim_request(user_id, sid, other, "running-elsewhere")
    rid = str(uuid.uuid4())
    async with open_saver() as (_, saver):
        client = make_client(service_with(repo, user_id, saver, []))
        response = await chat(client, sid, ticket(user_id, sid, rid=rid))
    events = parse(response.text)
    assert events[-2]["error"]["code"] == "session_busy"
    assert events[-1] == {"type": "processing_complete", "request_id": rid, "status": "failed"}
    assert await repo.requests.get_request(user_id, rid) is None


# ===== SSE 전송 =====


async def _drain(tasks):
    await asyncio.gather(*list(tasks))


@pytest.mark.asyncio
async def test_closed_connection_does_not_stop_execution():
    finished = asyncio.Event()
    release = asyncio.Event()

    async def run(emit):
        await emit(ProcessingStartedEvent(request_id="r"))
        await release.wait()
        await emit(ProcessingStartedEvent(request_id="r"))
        finished.set()

    response = experience_map_stream.stream_run(run, request_id="r")
    body = response.body_iterator
    first = await body.__anext__()
    assert first.startswith("event: processing_started")
    await body.aclose()  # 화면 연결이 끊김
    release.set()
    await _drain(experience_map_stream._running)
    assert finished.is_set()


@pytest.mark.asyncio
async def test_ping_while_waiting_and_errors_become_error_then_failed():
    async def slow_then_busy(emit):
        await asyncio.sleep(0.05)
        raise SessionBusyError()

    response = experience_map_stream.stream_run(slow_then_busy, request_id="r", ping_seconds=0.01)
    chunks = [chunk async for chunk in response.body_iterator]
    events = parse("".join(chunks))
    assert events[0]["type"] == "ping"
    assert events[-2]["error"]["code"] == "session_busy"
    assert events[-1] == {"type": "processing_complete", "request_id": "r", "status": "failed"}

    async def broken(emit):
        raise RuntimeError("secret detail")

    response = experience_map_stream.stream_run(broken, request_id="r")
    text = "".join([chunk async for chunk in response.body_iterator])
    assert "secret detail" not in text
    assert parse(text)[0]["error"]["code"] == "internal_error"


# ===== 재시도 스트림 =====


def retry_path(sid):
    return f"/api/v1/experience-map/sessions/{sid}/retry/stream"


async def failed_chat(repo, user_id, saver, make_client, *, committer=None, after=()):
    """모델 오류로 실패한 요청을 하나 만든다. after는 재시도 때 쓸 모델 응답."""
    sid = (await repo.sessions.get_or_create_session(user_id, "200")).session_id
    rid = str(uuid.uuid4())
    service = service_with(
        repo, user_id, saver, [RuntimeError("모델 오류"), *after], committer=committer
    )
    client = make_client(service)
    response = await chat(client, sid, ticket(user_id, sid, rid=rid), "정산 경험 정리해줘")
    assert parse(response.text)[-1]["status"] == "failed"
    return sid, rid, client, service


@pytest.mark.asyncio
async def test_retry_runs_failed_request_again(open_saver, repo, user_id, make_client):
    async with open_saver() as (_, saver):
        sid, rid, client, service = await failed_chat(
            repo, user_id, saver, make_client, after=[AIMessage(content="다시 해봤어요.")]
        )
        failed = await repo.requests.get_request(user_id, rid)
        assert failed.retryable and failed.retry_expires_at is not None
        state = await client.get(
            f"/api/v1/experience-map/sessions/{sid}/state",
            headers=ticket(user_id, sid, scope="read"),
        )
        assert state.json()["retryable"] is True

        response = await client.post(retry_path(sid), headers=ticket(user_id, sid, rid=rid))
    events = parse(response.text)
    assert events[0]["type"] == "processing_started"
    assert events[-2]["message"]["ai_response"] == "다시 해봤어요."
    assert events[-1] == {"type": "processing_complete", "request_id": rid, "status": "completed"}
    row = await repo.requests.get_request(user_id, rid)
    assert row.status == "completed" and row.error is None and not row.retryable
    assert row.input_meta["retry_count"] == 1
    # 같은 대화 행을 다시 쓴다. 실패 답변은 남지 않는다.
    messages = (await service.get_messages(user_id, sid, cursor=None, limit=50)).messages
    assert len(messages) == 1
    assert messages[0].status == "completed" and messages[0].ai_responses == ["다시 해봤어요."]
    assert messages[0].user_message == "정산 경험 정리해줘"


@pytest.mark.asyncio
async def test_retry_finishes_without_running_when_already_saved(
    open_saver, repo, user_id, make_client
):
    committer = FakeCommitter(found=True)
    async with open_saver() as (_, saver):
        sid, rid, client, service = await failed_chat(
            repo, user_id, saver, make_client, committer=committer
        )
        response = await client.post(retry_path(sid), headers=ticket(user_id, sid, rid=rid))
    events = parse(response.text)
    assert [e["type"] for e in events] == [
        "processing_started",
        "commit_result",
        "message_complete",
        "processing_complete",
    ]
    assert events[-1]["status"] == "completed"
    assert committer.checked == [rid] and committer.sent == []
    assert service.runtime._model.responses == []  # 모델을 다시 부르지 않았다.
    row = await repo.requests.get_request(user_id, rid)
    assert row.status == "completed" and row.committed_activity_version is not None


@pytest.mark.asyncio
async def test_retry_fails_again_when_save_history_cannot_be_checked(
    open_saver, repo, user_id, make_client
):
    committer = FakeCommitter(found=RuntimeError("메인 서버 오류"))
    async with open_saver() as (_, saver):
        sid, rid, client, _ = await failed_chat(
            repo, user_id, saver, make_client, committer=committer
        )
        response = await client.post(retry_path(sid), headers=ticket(user_id, sid, rid=rid))
    events = parse(response.text)
    assert events[-2]["error"]["code"] == "commit_check_failed"
    assert events[-1]["status"] == "failed"
    row = await repo.requests.get_request(user_id, rid)
    # 다시 눌러 볼 수 있다.
    assert row.status == "failed" and row.retryable


@pytest.mark.asyncio
async def test_retry_is_refused_before_stream(open_saver, repo, user_id, clean_db, make_client):
    async with open_saver() as (_, saver):
        sid, rid, client, _ = await failed_chat(
            repo, user_id, saver, make_client, after=[AIMessage(content="새 질문 답")]
        )
        # 기간이 지남
        await clean_db.execute(
            "UPDATE ai_experience_request SET retry_expires_at=now()-interval '1 second' "
            "WHERE request_id=$1",
            uuid.UUID(rid),
        )
        expired = await client.post(retry_path(sid), headers=ticket(user_id, sid, rid=rid))
        assert (expired.status_code, expired.json()["code"]) == (410, "retry_expired")

        # 재시도할 수 없는 실패(중지 등)
        await clean_db.execute(
            "UPDATE ai_experience_request SET retryable=false WHERE request_id=$1",
            uuid.UUID(rid),
        )
        blocked = await client.post(retry_path(sid), headers=ticket(user_id, sid, rid=rid))
        assert (blocked.status_code, blocked.json()["code"]) == (409, "retry_not_allowed")

        # 뒤에 새 요청이 있으면 마지막 요청이 아니다.
        await clean_db.execute(
            "UPDATE ai_experience_request SET retryable=true, "
            "retry_expires_at=now()+interval '1 hour' WHERE request_id=$1",
            uuid.UUID(rid),
        )
        await chat(client, sid, ticket(user_id, sid, rid=str(uuid.uuid4())), "다른 질문")
        old = await client.post(retry_path(sid), headers=ticket(user_id, sid, rid=rid))
        assert (old.status_code, old.json()["code"]) == (409, "retry_not_allowed")

        missing = await client.post(
            retry_path(sid), headers=ticket(user_id, sid, rid=str(uuid.uuid4()))
        )
        assert missing.status_code == 404
    row = await repo.requests.get_request(user_id, rid)
    assert row.status == "failed"
