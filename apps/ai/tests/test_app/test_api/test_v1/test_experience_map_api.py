"""프로그램 설명: 경험정리 API 인증·기존 조회·실행 차단 통합 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-4: API 검증의 조회 서비스 주입·참조를 신규 패키지로 전환 |
| 2026.12.16 | 최진혁 | FO-246 1-3: 과거·신규 저장 결과의 활동 버전 조회 호환 검증 |
| 2026.12.15 | 최진혁 | FO-246: 인증 기반과 분리된 세션·대화·요청 저장소를 사용하도록 연결 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진·업로드 참조 제거, 조회·실행 차단 검증 |
"""

import json
import time
import uuid
from unittest.mock import AsyncMock

import httpx
import jwt
import pytest
import pytest_asyncio
from fastapi import FastAPI

from app.middleware.experience_map_ticket import ExperienceMapTicketMiddleware
from features.experience_agent import service as service_module
from features.experience_agent.service import ExperienceMapService
from features.experience_agent.storage import ExperienceRepository

SECRET = "experience-map-api-test-secret-32bytes"


def make_ticket(
    user_id: str,
    session_id: str,
    *,
    block_id: str = "200",
    scope: str = "turn",
    request_id: str | None = None,
    expires_in: int = 300,
) -> str:
    """티켓 발급 (메인 서버 2026-09-27 변경: scope·rid 포함).

    `scope="turn"`이면 `request_id`(없으면 새로 만든 UUID)를 `rid`로 싣는다.
    턴 실행(chat/stream·retry/stream)의 request_id는 이제 body가 아니라
    이 `rid`에서 온다.
    """
    now = int(time.time())
    claims = {
        "sub": user_id,
        "sid": session_id,
        "bid": block_id,
        "scope": scope,
        "iat": now,
        "exp": now + expires_in,
    }
    if scope == "turn":
        claims["rid"] = request_id or str(uuid.uuid4())
    return jwt.encode(claims, SECRET, algorithm="HS256")


def turn_headers(user_id: str, session_id: str, request_id: str) -> dict:
    """특정 request_id를 rid로 싣은 턴 티켓 Authorization 헤더."""
    return {"Authorization": f"Bearer {make_ticket(user_id, session_id, request_id=request_id)}"}


@pytest.fixture
def service(clean_db):
    return ExperienceMapService(repository=ExperienceRepository(clean_db))


@pytest_asyncio.fixture
async def client(service, monkeypatch):
    from app.api.v1.experience_map import compatibility_router, router

    monkeypatch.setattr(service_module, "_service", service)
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.include_router(compatibility_router)
    app.add_middleware(ExperienceMapTicketMiddleware, secret_provider=lambda: SECRET)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        yield client


@pytest.mark.asyncio
@pytest.mark.parametrize("operation", ["chat", "retry"])
async def test_disabled_execution_does_not_claim_or_save_message(
    client, service, user_id, monkeypatch, operation
):
    sid, _ = await service.create_session(user_id, "200")
    rid = str(uuid.uuid4())
    claim = AsyncMock(side_effect=AssertionError("요청을 접수하면 안 됨"))
    monkeypatch.setattr(service.repository.requests, "claim_request", claim)
    kwargs = {"headers": turn_headers(user_id, sid, rid)}
    if operation == "chat":
        kwargs["data"] = {"request": json.dumps({"user_message": "경험 정리해줘"})}
        kwargs["files"] = [("files", ("보고서.txt", b"private text", "text/plain"))]
    response = await client.post(
        f"/api/v1/experience-map/sessions/{sid}/{operation}/stream", **kwargs
    )
    assert response.status_code == 503
    assert response.headers["content-type"].startswith("application/json")
    assert response.json()["code"] == "experience_agent_unavailable"
    assert await service.repository.requests.get_request(user_id, rid) is None
    claim.assert_not_awaited()
    assert (await service.get_messages(user_id, sid, cursor=None, limit=50)).messages == []


@pytest.mark.asyncio
async def test_reads_and_cancel_respect_session_path(client, service, user_id):
    a, _ = await service.create_session(user_id, "200")
    b, _ = await service.create_session(user_id, "201")
    rid = str(uuid.uuid4())
    await service.repository.requests.claim_request(user_id, b, rid, "existing")
    headers = {"Authorization": f"Bearer {make_ticket(user_id, a, scope='read')}"}
    path = f"/api/v1/experience-map/sessions/{a}"
    for suffix in ["/state", "/messages"]:
        assert (await client.get(path + suffix, headers=headers)).status_code == 200
    assert (await client.get(path + f"/requests/{rid}", headers=headers)).status_code == 404
    assert (await client.post(path + f"/requests/{rid}/cancel", headers=headers)).status_code == 404
    own = {"Authorization": f"Bearer {make_ticket(user_id, b, scope='read')}"}
    own_path = f"/api/v1/experience-map/sessions/{b}/requests/{rid}"
    assert (await client.get(own_path, headers=own)).json()["status"] == "running"
    result = await client.post(own_path + "/cancel", headers=own)
    assert result.status_code == 204 and result.content == b""


@pytest.mark.asyncio
async def test_authentication_still_precedes_unavailable_response(client, service, user_id):
    sid, _ = await service.create_session(user_id, "200")
    path = f"/api/v1/experience-map/sessions/{sid}/retry/stream"
    assert (await client.post(path)).status_code == 401
    read = {"Authorization": f"Bearer {make_ticket(user_id, sid, scope='read')}"}
    assert (await client.post(path, headers=read)).status_code == 403
    wrong = turn_headers(user_id, str(uuid.uuid4()), str(uuid.uuid4()))
    assert (await client.post(path, headers=wrong)).status_code == 403


@pytest.mark.asyncio
async def test_session_creation_alias_and_history_cursor_validation(client, user_id):
    a = await client.post("/sessions", json={"user_id": user_id, "block_id": "200"})
    b = await client.post(
        "/api/v1/experience-map/sessions", json={"user_id": user_id, "block_id": "200"}
    )
    assert a.status_code == b.status_code == 200 and a.json() == b.json()
    sid = a.json()["session_id"]
    headers = {"Authorization": f"Bearer {make_ticket(user_id, sid, scope='read')}"}
    result = await client.get(
        f"/api/v1/experience-map/sessions/{sid}/messages?cursor=bad", headers=headers
    )
    assert result.status_code == 422


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "activity_fields",
    [{}, {"activity_id": "200", "previous_activity_version": 7, "activity_version": 8}],
)
async def test_completed_result_suggestion_and_messages_remain_readable(
    client, service, user_id, seed_experience_message, activity_fields
):
    """옛 엔진의 저장 결과를 새 실행 없이 원래 버전·내용 그대로 반환한다."""
    sid, _ = await service.create_session(user_id, "200")
    rid = str(uuid.uuid4())
    claimed = await service.repository.requests.claim_request(user_id, sid, rid, "historical")
    result = {
        "request_id": rid,
        **activity_fields,
        "previous_version": 42,
        "map_version": 43,
        "revert_to_version": 42,
        "can_revert": True,
        "applied": [
            {"item_id": "it_1", "action": "update", "block_id": "401", "path": "활동 > 주요성과"}
        ],
        "dropped": [],
    }
    suggestion = {
        "gap": {
            "gap_id": str(uuid.uuid4()),
            "gap_type": "extend_block",
            "anchor_block_id": "401",
            "path": "활동 > 주요성과",
            "message": "어떻게 확인했나요?",
        },
        "message": "성과를 확인한 방법도 알려주세요.",
    }
    await service.repository.requests.mark_request_completed(
        user_id,
        rid,
        result=result,
        suggestion=suggestion,
        committed_version=43,
        owner_token=claimed.request.owner_token,
    )
    await seed_experience_message(
        user_id,
        sid,
        rid,
        user_message="처리 시간을 30% 줄였어.",
        ai_responses=["처리 시간 30% 단축을 기록했어요."],
        attachments=[{"filename": "보고서.pdf", "content_type": "application/pdf"}],
        can_revert=True,
        channel="KAKAO",
    )
    before = await service.repository.requests.get_request(user_id, rid)
    headers = {"Authorization": f"Bearer {make_ticket(user_id, sid, scope='read')}"}
    base = f"/api/v1/experience-map/sessions/{sid}"
    response = await client.get(base + f"/requests/{rid}", headers=headers)
    assert response.status_code == 200
    assert response.json()["result"] == result
    assert response.json()["suggestion"] == suggestion
    messages = await client.get(base + "/messages", headers=headers)
    assert messages.status_code == 200
    message = messages.json()["messages"][0]
    assert message["user_message"] == "처리 시간을 30% 줄였어."
    assert message["ai_responses"] == ["처리 시간 30% 단축을 기록했어요."]
    assert message["attachments"][0]["filename"] == "보고서.pdf"
    assert message["channel"] == "KAKAO"
    assert (await client.get(base + "/state", headers=headers)).json()["status"] == "ready"
    assert await service.repository.requests.get_request(user_id, rid) == before
