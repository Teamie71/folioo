"""프로그램 설명: 로컬 Dev 데모 서버 API·SSE 스트리밍 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 데모 서버 설정·활동 조회·SSE 채팅/선택 제출·취소 엔드포인트 검증 [FO-253] |
| 2026.12.22 | 최진혁 | 실제 저장 가능 여부의 메인 서버 키 이름 검증 [FO-253] |
"""

import json
from collections.abc import AsyncIterator
from typing import Any

import httpx
import pytest

from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.studio import StudioSettings
from scripts.experience_map.demo.runtime_bridge import DemoConfig, DemoRuntimeBridge
from scripts.experience_map.demo.server import create_app


class FakeDemoBridge:
    """외부 DB·LLM 없이 데모 서버의 HTTP·SSE 계약을 검증하는 대역."""

    def __init__(self) -> None:
        self.cancelled: list[tuple[str, str]] = []
        self.chat_calls: list[dict[str, Any]] = []
        self.selection_calls: list[dict[str, Any]] = []

    async def open(self) -> None:
        pass

    async def close(self) -> None:
        pass

    def config(self) -> DemoConfig:
        return DemoConfig(
            default_user_id="101",
            default_activity_id="202",
            developer="jinhyeok",
            commit_available=True,
        )

    async def list_activities(self, user_id: str) -> list[dict[str, Any]]:
        if user_id == "bad":
            raise ValueError("user_id는 양의 정수 문자열이어야 합니다.")
        return [{"activity_id": "202", "name": "인턴 프로젝트", "activity_version": 3}]

    async def get_activity_bundle(self, user_id: str, activity_id: str) -> dict[str, Any]:
        if activity_id == "999":
            raise SessionNotFoundError()
        return {
            "activity": {
                "user_id": user_id,
                "activity_id": activity_id,
                "name": "인턴 프로젝트",
                "activity_version": 3,
                "map_version": 12,
            },
            "blocks": [],
            "session_id": "00000000-0000-0000-0000-000000000001",
            "messages": [],
            "attachments": [],
            "pending_selection": None,
        }

    async def stream_chat(
        self,
        *,
        user_id: str,
        activity_id: str,
        user_message: str,
        allow_commit: bool = False,
    ) -> AsyncIterator[dict[str, Any]]:
        self.chat_calls.append(
            {
                "user_id": user_id,
                "activity_id": activity_id,
                "user_message": user_message,
                "allow_commit": allow_commit,
            }
        )
        yield {"event": "started", "request_id": "req-1", "session_id": "sess-1"}
        yield {
            "event": "progress",
            "step": "experience_organize",
            "status": "running",
            "phrase": "경험을 정리하고 있어요.",
        }
        yield {
            "event": "result",
            "status": "failed",
            "code": "commit_not_connected",
            "request_id": "req-1",
            "session_id": "sess-1",
            "final_responses": [],
            "draft": {"version": 1, "items": [{"item_id": "it_1", "action": "add"}]},
        }

    async def stream_selection(
        self,
        *,
        user_id: str,
        activity_id: str,
        request_id: str,
        selection_id: str,
        candidate_ids: list[str],
        allow_commit: bool = False,
    ) -> AsyncIterator[dict[str, Any]]:
        self.selection_calls.append(
            {
                "user_id": user_id,
                "activity_id": activity_id,
                "request_id": request_id,
                "selection_id": selection_id,
                "candidate_ids": candidate_ids,
                "allow_commit": allow_commit,
            }
        )
        yield {"event": "started", "request_id": request_id, "session_id": "sess-1"}
        yield {
            "event": "result",
            "status": "completed",
            "request_id": request_id,
            "session_id": "sess-1",
            "final_responses": ["선택한 경험을 정리했어요."],
        }

    async def cancel_request(self, *, user_id: str, request_id: str) -> dict[str, Any]:
        self.cancelled.append((user_id, request_id))
        return {"request_id": request_id, "cancelled_task": True, "closed_waiting": False}


def _parse_sse(text: str) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for block in text.strip().split("\n\n"):
        line = block.strip()
        if line.startswith("data:"):
            events.append(json.loads(line[5:].strip()))
    return events


@pytest.mark.asyncio
async def test_demo_server_config_index_and_activity_endpoints() -> None:
    """정적 화면, 안전한 기본 설정, 활동 목록·상세 조회 및 오류 코드를 검증한다."""
    bridge = FakeDemoBridge()
    app = create_app(bridge)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1"
    ) as client:
        index_res = await client.get("/")
        assert index_res.status_code == 200
        assert "Folioo 경험정리 에이전트 Dev Demo" in index_res.text

        cfg = (await client.get("/api/config")).json()
        assert cfg == {
            "default_user_id": "101",
            "default_activity_id": "202",
            "developer": "jinhyeok",
            "commit_available": True,
        }
        assert "database_url" not in cfg

        activities = (await client.get("/api/activities", params={"user_id": "101"})).json()
        assert activities["activities"][0]["activity_id"] == "202"

        bad = await client.get("/api/activities", params={"user_id": "bad"})
        assert bad.status_code == 400

        bundle = (
            await client.get("/api/activity", params={"user_id": "101", "activity_id": "202"})
        ).json()
        assert bundle["activity"]["name"] == "인턴 프로젝트"

        missing = await client.get("/api/activity", params={"user_id": "101", "activity_id": "999"})
        assert missing.status_code == 404


@pytest.mark.asyncio
async def test_demo_server_chat_selection_and_cancel_flows() -> None:
    """채팅 SSE 스트리밍, 복수 선택 제출, 요청 취소가 브리지와 올바르게 연결된다."""
    bridge = FakeDemoBridge()
    app = create_app(bridge)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1"
    ) as client:
        chat_res = await client.post(
            "/api/chat",
            json={
                "user_id": "101",
                "activity_id": "202",
                "user_message": "성과 정리해줘",
                "allow_commit": False,
            },
        )
        assert chat_res.status_code == 200
        events = _parse_sse(chat_res.text)
        assert [e["event"] for e in events] == ["started", "progress", "result"]
        assert events[2]["draft"]["items"][0]["action"] == "add"
        assert bridge.chat_calls[0]["allow_commit"] is False

        sel_res = await client.post(
            "/api/selection",
            json={
                "user_id": "101",
                "activity_id": "202",
                "request_id": "req-1",
                "selection_id": "00000000-0000-0000-0000-000000000002",
                "candidate_ids": ["cand_1"],
                "allow_commit": True,
            },
        )
        assert sel_res.status_code == 200
        sel_events = _parse_sse(sel_res.text)
        assert sel_events[-1]["status"] == "completed"
        assert bridge.selection_calls[0]["candidate_ids"] == ["cand_1"]

        cancel_res = await client.post(
            "/api/cancel", json={"user_id": "101", "request_id": "req-1"}
        )
        assert cancel_res.status_code == 200
        assert cancel_res.json()["cancelled_task"] is True
        assert bridge.cancelled == [("101", "req-1")]


@pytest.mark.parametrize(
    "env,available",
    [
        ({"MAIN_BACKEND_URL": "http://main.test", "MAIN_BACKEND_API_KEY": "k"}, True),
        ({"MAIN_BACKEND_URL": "http://main.test", "INTERNAL_API_KEY": "k"}, False),
    ],
)
def test_commit_toggle_uses_main_backend_api_key(monkeypatch, env, available) -> None:
    """실제 저장 토글은 메인 서버 클라이언트가 쓰는 MAIN_BACKEND_API_KEY로만 켠다."""
    for name in ("MAIN_BACKEND_URL", "MAIN_BACKEND_API_KEY", "INTERNAL_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    assert bridge.config().commit_available is available
