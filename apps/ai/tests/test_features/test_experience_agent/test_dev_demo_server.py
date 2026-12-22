"""프로그램 설명: 로컬 Dev 데모 서버 API·SSE 스트리밍 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 활동 생성과 드라이런 변경안 회귀 검증 [FO-253] |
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

    async def create_activity(self, user_id: str, name: str) -> dict[str, str]:
        return {"activity_id": "203", "name": name}

    async def upload_file(self, user_id, file):
        return {"attachment_id": "00000000-0000-0000-0000-000000000003", "filename": file.filename}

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
        user_message: str | None,
        attachment_ids: list[str] | None = None,
        allow_commit: bool = False,
    ) -> AsyncIterator[dict[str, Any]]:
        self.chat_calls.append(
            {
                "user_id": user_id,
                "activity_id": activity_id,
                "user_message": user_message,
                "allow_commit": allow_commit,
                "attachment_ids": attachment_ids,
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
            "create_available": False,
            "upload_available": False,
        }
        assert "database_url" not in cfg

        created = await client.post("/api/activities", json={"user_id": "101", "name": "새 활동"})
        assert created.json() == {"activity_id": "203", "name": "새 활동"}

        uploaded = await client.post(
            "/api/attachments",
            data={"user_id": "101"},
            files={"file": ("테스트.txt", b"test", "text/plain")},
        )
        assert uploaded.status_code == 200
        assert uploaded.json()["filename"] == "테스트.txt"
        cross_origin = await client.post(
            "/api/attachments",
            data={"user_id": "101"},
            files={"file": ("테스트.txt", b"test", "text/plain")},
            headers={"Origin": "https://untrusted.example"},
        )
        assert cross_origin.status_code == 403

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

        file_id = "00000000-0000-0000-0000-000000000003"
        only_file = await client.post(
            "/api/chat",
            json={"user_id": "101", "activity_id": "202", "attachment_ids": [file_id]},
        )
        assert _parse_sse(only_file.text)[0]["event"] == "started"
        assert bridge.chat_calls[-1]["user_message"] is None
        assert bridge.chat_calls[-1]["attachment_ids"] == [file_id]
        duplicate = await client.post(
            "/api/chat",
            json={"user_id": "101", "activity_id": "202", "attachment_ids": [file_id, file_id]},
        )
        assert duplicate.status_code == 422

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


@pytest.mark.asyncio
async def test_bundle_loads_all_message_pages_and_latest_pending_selection(monkeypatch) -> None:
    """50건을 넘는 대화에서도 마지막 메시지와 선택 대기를 확인한다."""
    from types import SimpleNamespace

    from scripts.experience_map.demo import runtime_bridge as module

    session_id = "00000000-0000-0000-0000-000000000001"
    rows = [
        SimpleNamespace(
            id=i,
            request_id=str(i),
            user_message=f"message {i}",
            ai_responses=[],
            status="running" if i == 101 else "completed",
            can_revert=False,
            channel="WEB",
            selection_result=None,
            created_at=None,
        )
        for i in range(1, 102)
    ]
    calls = []

    class Messages:
        async def list_messages(self, uid, sid, *, cursor, limit):
            calls.append(cursor)
            start = cursor or 0
            page = rows[start : start + limit]
            return page, page[-1].id if start + limit < len(rows) else None

    class Pool:
        async def fetchrow(self, *args):
            return {"session_id": session_id}

    class MapRepo:
        def __init__(self, pool):
            pass

        async def get_activity_snapshot(self, *args):
            return SimpleNamespace(
                activity=SimpleNamespace(model_dump=lambda **kwargs: {}), blocks=[]
            )

    class Catalog:
        def __init__(self, pool):
            pass

        async def search_activity_files(self, **kwargs):
            return SimpleNamespace(files=[])

    class Runtime:
        async def selection_event(self, uid, request_id, **kwargs):
            assert request_id == "101"
            return SimpleNamespace(model_dump=lambda **kwargs: {"request_id": request_id})

    monkeypatch.setattr(module, "ExperienceMapRepository", MapRepo)
    monkeypatch.setattr(module, "ActivityFileRepository", Catalog)
    monkeypatch.setattr(
        module, "ExperienceRepository", lambda pool: SimpleNamespace(messages=Messages())
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_require_pools", lambda: (Pool(), None))
    monkeypatch.setattr(bridge, "_build_runtime", lambda **kwargs: Runtime())
    bundle = await bridge.get_activity_bundle("1", "2")
    assert calls == [None, 50, 100]
    assert len(bundle["messages"]) == 101
    assert bundle["pending_selection"] == {"request_id": "101"}


@pytest.mark.asyncio
@pytest.mark.parametrize("selection", [False, True])
@pytest.mark.parametrize("at_progress", [False, True])
async def test_disconnected_stream_requests_cooperative_stop(
    monkeypatch, selection, at_progress
) -> None:
    """채팅·선택 스트림 연결 종료 시 백그라운드 실행을 끝까지 정리한다."""
    import asyncio
    from types import SimpleNamespace
    from uuid import uuid4

    from scripts.experience_map.demo import runtime_bridge as module

    started, stopped, stop_requested = asyncio.Event(), asyncio.Event(), asyncio.Event()
    session_id, request_id = str(uuid4()), str(uuid4())

    async def run(*args, **kwargs):
        assert "on_cancel_claimed" not in kwargs
        started.set()
        try:
            if at_progress:
                await kwargs["progress"]("block_edit", "running")
            await stop_requested.wait()
        finally:
            stopped.set()

    async def activity(*args):
        return None

    async def session(*args):
        return SimpleNamespace(session_id=session_id)

    async def request(*args):
        return SimpleNamespace(session_id=session_id)

    async def message(*args):
        return object()

    cancellation_requests = []

    async def request_cancellation(*args):
        cancellation_requests.append(args)
        stop_requested.set()
        return True

    closed = []

    async def cancel_waiting(*args):
        closed.append(args)
        return True

    runtime = SimpleNamespace(
        map_reader=SimpleNamespace(get_current_activity=activity),
        repository=SimpleNamespace(
            sessions=SimpleNamespace(get_or_create_session=session),
            requests=SimpleNamespace(
                get_request=request, request_cancellation=request_cancellation
            ),
            messages=SimpleNamespace(get_message=message),
        ),
        graph=SimpleNamespace(with_config=lambda **kwargs: None),
        run=run,
        submit_selection=run,
        cancel_waiting=cancel_waiting,
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_build_runtime", lambda **kwargs: runtime)
    monkeypatch.setattr(module, "stored_turn", lambda row, msg: SimpleNamespace(activity_id="2"))
    if selection:
        stream = bridge.stream_selection(
            user_id="1",
            activity_id="2",
            request_id=request_id,
            selection_id=str(uuid4()),
            candidate_ids=["candidate"],
        )
    else:
        stream = bridge.stream_chat(user_id="1", activity_id="2", user_message="test")
    first = await anext(stream)
    actual_request_id = first["request_id"]
    if at_progress:
        assert (await anext(stream))["event"] == "progress"
    else:
        waiting = asyncio.create_task(anext(stream))
        await started.wait()
        waiting.cancel()
        with pytest.raises(asyncio.CancelledError):
            await waiting
    await stream.aclose()
    await asyncio.wait_for(asyncio.gather(*bridge._stop_tasks.values()), timeout=1)
    assert stopped.is_set()
    assert bridge._active_tasks == {}
    assert cancellation_requests == [("1", actual_request_id)]
    assert closed == [("1", actual_request_id)]


@pytest.mark.asyncio
@pytest.mark.parametrize("case", ["committed", "unknown", "selection"])
async def test_stop_settles_request_after_runner_finishes(case) -> None:
    """저장 중에는 전송을 기다리고, 결과 불명이면 실패로 단정하지 않는다."""
    import asyncio
    from datetime import UTC, datetime, timedelta
    from types import SimpleNamespace

    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    stop_requested, finish_send = asyncio.Event(), asyncio.Event()
    row = SimpleNamespace(
        status="running", lease_expires_at=datetime.now(UTC) - timedelta(seconds=1)
    )
    calls = []

    async def run():
        await stop_requested.wait()
        await finish_send.wait()
        calls.append("runner_finished")

    async def request_cancellation(*args):
        calls.append("stop_requested")
        stop_requested.set()
        return True

    async def get_request(*args):
        return row

    async def cancel_waiting(*args):
        calls.append("check_waiting")
        return False

    async def settle_expired(*args):
        calls.append("confirm_result")
        row.status = {"committed": "completed", "unknown": "running", "selection": "failed"}[case]

    runtime = SimpleNamespace(
        repository=SimpleNamespace(
            requests=SimpleNamespace(
                request_cancellation=request_cancellation, get_request=get_request
            )
        ),
        cancel_waiting=cancel_waiting,
        settle_expired=settle_expired,
    )
    runner = asyncio.create_task(run())
    bridge._track_runner("request", runner, runtime)
    bridge._schedule_stop(runtime, "1", "request", runner)
    await asyncio.wait_for(stop_requested.wait(), timeout=1)
    assert not runner.cancelled() and not runner.done()
    assert row.status == "running"
    finish_send.set()
    await asyncio.wait_for(asyncio.gather(*bridge._stop_tasks.values()), timeout=1)
    assert calls == ["stop_requested", "runner_finished", "check_waiting", "confirm_result"]
    assert (
        row.status == {"committed": "completed", "unknown": "running", "selection": "failed"}[case]
    )


@pytest.mark.asyncio
async def test_stop_retries_until_new_request_is_recorded() -> None:
    """원문이 DB에 생기기 전에 연결이 끊겨도 중단 표시를 다시 시도한다."""
    import asyncio
    from types import SimpleNamespace

    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    stop_requested = asyncio.Event()
    calls = []

    async def run():
        await stop_requested.wait()

    async def request_cancellation(*args):
        calls.append(args)
        if len(calls) == 1:
            return False
        stop_requested.set()
        return True

    async def cancel_waiting(*args):
        return True

    runtime = SimpleNamespace(
        repository=SimpleNamespace(
            requests=SimpleNamespace(request_cancellation=request_cancellation)
        ),
        cancel_waiting=cancel_waiting,
    )
    runner = asyncio.create_task(run())
    bridge._schedule_stop(runtime, "1", "request", runner)
    await asyncio.wait_for(asyncio.gather(*bridge._stop_tasks.values()), timeout=1)
    assert calls == [("1", "request"), ("1", "request")]


@pytest.mark.asyncio
async def test_stream_closed_after_runner_finished_still_closes_waiting(monkeypatch) -> None:
    """진행 이벤트 직후 실행이 끝나도 전달되지 않은 선택 대기를 정리한다."""
    import asyncio
    from types import SimpleNamespace
    from uuid import uuid4

    closed = []

    async def run(*args, **kwargs):
        await kwargs["progress"]("block_edit", "running")
        return object()

    async def activity(*args):
        return None

    async def session(*args):
        return SimpleNamespace(session_id=str(uuid4()))

    async def cancel_waiting(*args):
        closed.append(args)
        return True

    async def request_cancellation(*args):
        return False

    runtime = SimpleNamespace(
        map_reader=SimpleNamespace(get_current_activity=activity),
        repository=SimpleNamespace(
            sessions=SimpleNamespace(get_or_create_session=session),
            requests=SimpleNamespace(request_cancellation=request_cancellation),
        ),
        graph=SimpleNamespace(with_config=lambda **kwargs: None),
        run=run,
        cancel_waiting=cancel_waiting,
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_build_runtime", lambda **kwargs: runtime)
    stream = bridge.stream_chat(user_id="1", activity_id="2", user_message="test")
    started = await anext(stream)
    assert (await anext(stream))["event"] == "progress"
    await asyncio.sleep(0)
    await stream.aclose()
    await asyncio.wait_for(asyncio.gather(*bridge._stop_tasks.values()), timeout=1)
    assert closed == [("1", started["request_id"])]


@pytest.mark.asyncio
async def test_selection_disconnect_immediately_after_started_closes_waiting(monkeypatch) -> None:
    """시작 이벤트 직후 연결이 닫히면 선택을 실행하지 않고 기존 대기를 닫는다."""
    import asyncio
    from types import SimpleNamespace
    from uuid import uuid4

    from scripts.experience_map.demo import runtime_bridge as module

    request_id, session_id = str(uuid4()), str(uuid4())
    row = SimpleNamespace(session_id=session_id, status="running", cancelled=False)
    calls = []

    async def get_request(*args):
        return row

    async def get_message(*args):
        return object()

    async def request_cancellation(uid, rid):
        calls.append(("cancel", uid, rid))
        row.cancelled = True
        return True

    async def cancel_waiting(uid, rid):
        calls.append(("close", uid, rid))
        assert row.cancelled
        row.status = "failed"
        return True

    async def submit_selection(*args, **kwargs):
        pytest.fail("연결이 끊긴 선택을 실행하면 안 됩니다.")

    runtime = SimpleNamespace(
        repository=SimpleNamespace(
            requests=SimpleNamespace(
                get_request=get_request, request_cancellation=request_cancellation
            ),
            messages=SimpleNamespace(get_message=get_message),
        ),
        cancel_waiting=cancel_waiting,
        submit_selection=submit_selection,
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_build_runtime", lambda **kwargs: runtime)
    monkeypatch.setattr(module, "stored_turn", lambda *args: SimpleNamespace(activity_id="2"))
    stream = bridge.stream_selection(
        user_id="1",
        activity_id="2",
        request_id=request_id,
        selection_id=str(uuid4()),
        candidate_ids=["candidate"],
    )
    assert (await anext(stream))["event"] == "started"
    await stream.aclose()
    await asyncio.wait_for(asyncio.gather(*bridge._stop_tasks.values()), timeout=1)
    assert calls == [("cancel", "1", request_id), ("close", "1", request_id)]
    assert row.status == "failed"
    assert bridge._active_tasks == {}


@pytest.mark.asyncio
@pytest.mark.parametrize("first_running", [False, True])
async def test_duplicate_selection_disconnect_does_not_cancel_original(
    monkeypatch, first_running
) -> None:
    """원래 연결의 시작 직후·실행 중 모두 중복 연결은 원래 요청을 중단하지 못한다."""
    import asyncio
    from types import SimpleNamespace
    from uuid import uuid4

    from scripts.experience_map.demo import runtime_bridge as module

    request_id, session_id = str(uuid4()), str(uuid4())
    running, release = asyncio.Event(), asyncio.Event()
    calls = []

    async def get_request(*args):
        return SimpleNamespace(session_id=session_id)

    async def get_message(*args):
        return object()

    async def request_cancellation(*args):
        calls.append("cancel")
        return True

    async def cancel_waiting(*args):
        calls.append("close")
        return True

    async def submit_selection(*args, **kwargs):
        calls.append("submit")
        running.set()
        await release.wait()
        return object()

    runtime = SimpleNamespace(
        repository=SimpleNamespace(
            requests=SimpleNamespace(
                get_request=get_request, request_cancellation=request_cancellation
            ),
            messages=SimpleNamespace(get_message=get_message),
        ),
        cancel_waiting=cancel_waiting,
        submit_selection=submit_selection,
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_build_runtime", lambda **kwargs: runtime)
    monkeypatch.setattr(module, "stored_turn", lambda *args: SimpleNamespace(activity_id="2"))

    async def serialize(*args):
        return {"status": "completed"}

    monkeypatch.setattr(bridge, "_serialize_result", serialize)
    arguments = {
        "user_id": "1",
        "activity_id": "2",
        "request_id": request_id,
        "selection_id": str(uuid4()),
        "candidate_ids": ["candidate"],
    }
    first = bridge.stream_selection(**arguments)
    duplicate = bridge.stream_selection(**arguments)
    assert (await anext(first))["event"] == "started"
    running_result = None
    if first_running:
        running_result = asyncio.create_task(anext(first))
        await asyncio.wait_for(running.wait(), timeout=1)
    with pytest.raises(ValueError, match="이미 처리 중"):
        await anext(duplicate)
    await duplicate.aclose()
    assert calls == (["submit"] if first_running else [])
    if running_result is None:
        running_result = asyncio.create_task(anext(first))
        await asyncio.wait_for(running.wait(), timeout=1)
    release.set()
    assert (await asyncio.wait_for(running_result, timeout=1))["status"] == "completed"
    await first.aclose()
    assert calls == ["submit"]
    assert not bridge._selection_connections
    assert not bridge._stop_tasks


@pytest.mark.asyncio
@pytest.mark.parametrize("confirmed", [True, False])
async def test_real_recovery_keeps_unknown_commit_open(monkeypatch, confirmed) -> None:
    """실제 복구기는 저장 확인 시 완료하고 결과 불명이면 실패로 기록하지 않는다."""
    from datetime import UTC, datetime, timedelta
    from types import SimpleNamespace
    from uuid import uuid4

    from features.experience_agent.agent import runtime as module
    from features.experience_agent.agent.commit import CommitUnknownError

    owner, request_id, session_id = uuid4(), uuid4(), uuid4()
    row = SimpleNamespace(
        status="running",
        lease_expires_at=datetime.now(UTC) - timedelta(seconds=1),
        session_id=str(session_id),
        owner_token=str(owner),
        cancel_requested=True,
    )
    turn = SimpleNamespace(user_id="1", activity_id="2", session_id=session_id)
    state = SimpleNamespace(phase="committing", commit_request=object(), commit_result=None)
    completion = []

    async def get_request(*args):
        return row

    async def get_message(*args):
        return SimpleNamespace(id=1)

    async def activity(*args):
        return object()

    async def snapshot(*args):
        return SimpleNamespace(values={"phase": "committing"})

    async def claim(*args):
        return row

    async def confirm(*args):
        if not confirmed:
            raise CommitUnknownError("commit_check_required", "확인 중")
        return "저장 결과"

    async def complete(*args, **kwargs):
        completion.append(kwargs)
        return SimpleNamespace(request="완료 요청", message="완료 메시지")

    runtime = SimpleNamespace(
        repository=SimpleNamespace(
            requests=SimpleNamespace(get_request=get_request, claim_expired=claim),
            messages=SimpleNamespace(get_message=get_message),
            turns=SimpleNamespace(complete_turn=complete),
        ),
        map_reader=SimpleNamespace(get_current_activity=activity),
        graph=SimpleNamespace(aget_state=snapshot),
        _committer=object(),
    )
    monkeypatch.setattr(module, "stored_turn", lambda *args: turn)
    monkeypatch.setattr(
        module, "create_initial_state", lambda *args, **kwargs: SimpleNamespace(request=turn)
    )
    monkeypatch.setattr(module, "checkpoint_config", lambda request: {})
    monkeypatch.setattr(module, "AgentState", SimpleNamespace(model_validate=lambda values: state))
    monkeypatch.setattr(module, "confirm_commit", confirm)
    result = await module.AgentRuntime.settle_expired(runtime, "1", str(request_id))
    assert result.status == ("completed" if confirmed else "blocked")
    assert bool(completion) is confirmed
    if confirmed:
        assert completion[0]["allow_cancelled_commit"] is True
    else:
        assert result.code == "commit_check_required"


def test_demo_ui_regressions() -> None:
    """Node가 있는 환경에서 데모 화면의 실제 JS 표시 규칙을 검증한다."""
    import shutil
    import subprocess
    from pathlib import Path

    node = shutil.which("node")
    if node is None:
        pytest.skip("데모 화면 검증에는 Node.js가 필요합니다.")
    script = Path(__file__).with_name("test_dev_demo_ui.cjs")
    subprocess.run([node, "--test", str(script)], check=True, capture_output=True, text=True)


@pytest.mark.asyncio
@pytest.mark.parametrize("matches", [True, False])
async def test_create_activity_uses_authenticated_owner_and_version(monkeypatch, matches) -> None:
    """선택 사용자의 미분류 그룹과 인증 맵이 일치할 때만 메인 서버가 생성한다."""
    import httpx

    from scripts.experience_map.demo import runtime_bridge as module

    calls = []

    class Pool:
        async def fetchrow(self, query, user_id):
            assert user_id == 98
            return {"id": 10}

    def respond(request):
        calls.append((request.method, request.url.path))
        assert request.headers["authorization"] == "Bearer secret-test-token"
        if request.method == "GET":
            return httpx.Response(
                200,
                json={
                    "result": {
                        "mapVersion": "7",
                        "roots": [{"id": "10" if matches else "11", "kind": "GROUP_UNCATEGORIZED"}],
                    }
                },
            )
        assert json.loads(request.content) == {
            "kind": "EXPERIENCE",
            "parentId": "10",
            "content": "새 테스트",
            "expectedMapVersion": "7",
        }
        return httpx.Response(
            201, json={"result": {"id": "20", "kind": "EXPERIENCE", "parentId": "10"}}
        )

    original_client = httpx.AsyncClient
    monkeypatch.setattr(
        module.httpx,
        "AsyncClient",
        lambda **kwargs: original_client(transport=httpx.MockTransport(respond)),
    )
    monkeypatch.setenv("MAIN_BACKEND_URL", "http://main.test")
    monkeypatch.setenv("DEMO_MAIN_ACCESS_TOKEN", "secret-test-token")
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_require_pools", lambda: (Pool(), None))
    if matches:
        assert await bridge.create_activity("98", "새 테스트") == {
            "activity_id": "20",
            "name": "새 테스트",
        }
        assert calls == [("GET", "/experience-map"), ("POST", "/experience-map/blocks")]
    else:
        with pytest.raises(ValueError, match="일치하지"):
            await bridge.create_activity("98", "새 테스트")
        assert calls == [("GET", "/experience-map")]


@pytest.mark.asyncio
@pytest.mark.parametrize("same_scope", [True, False])
async def test_dry_run_reads_only_matching_checkpoint(monkeypatch, same_scope) -> None:
    """드라이런 변경안은 현재 요청의 검증된 체크포인트에서만 표시한다."""
    from types import SimpleNamespace
    from uuid import uuid4

    from features.experience_agent.agent.context import CurrentActivity
    from features.experience_agent.agent.runtime import AgentRunResult
    from features.experience_agent.agent.state import DraftState, create_initial_state
    from features.experience_agent.storage.turns import TurnInput
    from scripts.experience_map.demo import runtime_bridge as module

    turn = TurnInput(
        user_id="98", activity_id="20", session_id=uuid4(), request_id=uuid4(), user_message="정리"
    )
    activity = CurrentActivity(
        user_id="98", activity_id="20", name="테스트", activity_version=1, map_version=1
    )
    state = create_initial_state(turn, message_id=1, activity=activity)
    if not same_scope:
        turn_for_state = turn.model_copy(update={"request_id": uuid4()})
        state = create_initial_state(turn_for_state, message_id=1, activity=activity)
    state = state.model_copy(
        update={
            "draft": DraftState(
                version=1, items=({"item_id": "i1", "action": "add", "content": "내용"},)
            )
        }
    )

    async def get_request(*args):
        return SimpleNamespace(session_id=str(turn.session_id))

    async def get_message(*args):
        return object()

    async def snapshot(*args):
        return SimpleNamespace(values=state.checkpoint_values())

    runtime = SimpleNamespace(
        repository=SimpleNamespace(
            requests=SimpleNamespace(get_request=get_request),
            messages=SimpleNamespace(get_message=get_message),
        ),
        graph=SimpleNamespace(aget_state=snapshot),
    )
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(module, "stored_turn", lambda *args: turn)

    async def bundle(*args):
        return {}

    monkeypatch.setattr(bridge, "get_activity_bundle", bundle)
    result = await bridge._serialize_result(
        runtime,
        "98",
        "20",
        str(turn.request_id),
        str(turn.session_id),
        AgentRunResult("failed", code="commit_not_connected"),
    )
    assert bool(result["draft"]) is same_scope


@pytest.mark.asyncio
async def test_activity_creation_conflict_is_not_retried(monkeypatch) -> None:
    """활동 생성 충돌은 자동 재전송하지 않는다."""
    from scripts.experience_map.demo import runtime_bridge as module

    calls = []

    class Pool:
        async def fetchrow(self, *args):
            return {"id": 10}

    def respond(request):
        calls.append(request.method)
        if request.method == "GET":
            return httpx.Response(
                200,
                json={
                    "result": {
                        "mapVersion": "7",
                        "roots": [{"id": "10", "kind": "GROUP_UNCATEGORIZED"}],
                    }
                },
            )
        return httpx.Response(409)

    client = httpx.AsyncClient
    monkeypatch.setattr(
        module.httpx, "AsyncClient", lambda **kwargs: client(transport=httpx.MockTransport(respond))
    )
    monkeypatch.setenv("MAIN_BACKEND_URL", "http://main.test")
    monkeypatch.setenv("DEMO_MAIN_ACCESS_TOKEN", "test-token")
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    monkeypatch.setattr(bridge, "_require_pools", lambda: (Pool(), None))
    with pytest.raises(ValueError, match="새로고침"):
        await bridge.create_activity("98", "새 활동")
    assert calls == ["GET", "POST"]


@pytest.mark.asyncio
async def test_activity_creation_requires_user_token(monkeypatch) -> None:
    """내부 API 키만으로 사용자 활동 생성 권한을 대체하지 않는다."""
    monkeypatch.setenv("MAIN_BACKEND_URL", "http://main.test")
    monkeypatch.setenv("MAIN_BACKEND_API_KEY", "internal-key")
    monkeypatch.delenv("DEMO_MAIN_ACCESS_TOKEN", raising=False)
    bridge = DemoRuntimeBridge(StudioSettings("postgresql://x", "postgresql://y"), developer="")
    assert bridge.config().create_available is False
    with pytest.raises(ValueError, match="토큰"):
        await bridge.create_activity("98", "새 활동")
