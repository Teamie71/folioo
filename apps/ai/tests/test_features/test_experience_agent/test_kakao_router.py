"""프로그램 설명: 카카오 상태 조회·실행 불가 응답의 API 계약 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-5: 카카오 검증을 신규 채널·저장소 참조로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

카톡 턴 API 라우터 테스트 (서비스 대역)
"""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.kakao import kakao_router
from features.experience_agent.channels.kakao import set_kakao_service
from features.experience_agent.channels.kakao.schemas import KakaoTurnStatusResponse
from features.experience_agent.errors import (
    AgentUnavailableError,
    IdempotencyKeyReusedError,
    InvalidRequestError,
)
from features.experience_agent.storage.kakao import TurnRow

SESSION_ID = str(uuid.uuid4())


def _row(request_id: str, state: str = "ACCEPTED") -> TurnRow:
    return TurnRow(
        request_id=request_id,
        user_id="123",
        session_id=SESSION_ID,
        block_id="12",
        request_hash="h",
        utterance="u",
        expires_at=datetime.now(UTC),
        state=state,
        delivery_status="NOT_ATTEMPTED",
        usage_reported=False,
        complete_notified=False,
    )


class StubService:
    def __init__(self) -> None:
        self.error: Exception | None = None
        self.status: KakaoTurnStatusResponse | None = None
        self.accepted: list[tuple[str, object]] = []

    async def accept(self, session_id, request):
        if self.error:
            raise self.error
        self.accepted.append((session_id, request))
        return _row(request.request_id)

    async def get_status(self, request_id, user_id):
        return self.status


@pytest.fixture
def stub():
    service = StubService()
    set_kakao_service(service)
    yield service
    set_kakao_service(None)


@pytest.fixture
def client(stub):
    app = FastAPI()
    app.include_router(kakao_router)
    return TestClient(app)


def _body(**overrides) -> dict:
    data = {
        "user_id": "123",
        "block_id": "12",
        "request_id": str(uuid.uuid4()),
        "utterance": "동아리에서 축제 부스 운영했어요",
        "callback_url": "https://bot-api.kakao.com/v1/x",
        "expires_at": (datetime.now(UTC) + timedelta(seconds=50)).isoformat(),
    }
    return {**data, **overrides}


def test_accept_unavailable_is_503(client, stub):
    stub.error = AgentUnavailableError()
    response = client.post(f"/sessions/{SESSION_ID}/kakao/turns", json=_body())
    assert response.status_code == 503
    assert response.json()["code"] == "experience_agent_unavailable"
    assert stub.accepted == []


def test_accept_conflict_is_409(client, stub):
    stub.error = IdempotencyKeyReusedError()

    response = client.post(f"/sessions/{SESSION_ID}/kakao/turns", json=_body())

    assert response.status_code == 409


def test_accept_rejects_before_creating_work(client, stub):
    stub.error = InvalidRequestError("callback_url 호스트가 허용 목록에 없습니다.")

    response = client.post(f"/sessions/{SESSION_ID}/kakao/turns", json=_body())

    assert response.status_code == 422
    assert "callback" in response.json()["message"]


@pytest.mark.parametrize("overrides", [{"utterance": "가" * 501}, {"request_id": "x"}])
def test_accept_validates_body(client, stub, overrides):
    response = client.post(f"/sessions/{SESSION_ID}/kakao/turns", json=_body(**overrides))

    assert response.status_code == 422
    assert stub.accepted == []


def test_accept_with_malformed_session_id_is_404(client, stub):
    response = client.post("/sessions/not-a-uuid/kakao/turns", json=_body())

    assert response.status_code == 404


def test_status_returns_top_level_json_without_envelope(client, stub):
    rid = str(uuid.uuid4())
    stub.status = KakaoTurnStatusResponse(
        request_id=rid, state="SUCCEEDED", delivery_status="SUCCESS"
    )

    response = client.get(f"/kakao/turns/{rid}", params={"user_id": "123"})

    assert response.status_code == 200
    assert response.json() == {
        "request_id": rid,
        "state": "SUCCEEDED",
        "delivery_status": "SUCCESS",
    }


def test_status_404_when_missing(client, stub):
    response = client.get(f"/kakao/turns/{uuid.uuid4()}", params={"user_id": "123"})

    assert response.status_code == 404


def test_status_requires_user_id(client, stub):
    assert client.get(f"/kakao/turns/{uuid.uuid4()}").status_code == 422
