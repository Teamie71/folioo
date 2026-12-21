"""프로그램 설명: 경험정리 에이전트 로컬 Dev 데모 FastAPI 서버

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 127.0.0.1 전용 로컬 데모 API·SSE 스트리밍·정적 UI 서빙 구현 [FO-253] |

로컬 개발·검증 전용 서버이며 운영 서비스(`app/main.py`)와 완전히 분리된다.
"""

import json
import os
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Protocol

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

_AI_ROOT = Path(__file__).resolve().parents[3]
if str(_AI_ROOT) not in sys.path:
    sys.path.insert(0, str(_AI_ROOT))

from features.experience_agent.errors import (  # noqa: E402
    MapNotInitializedError,
    SessionNotFoundError,
)
from scripts.experience_map.demo.runtime_bridge import (  # noqa: E402
    DemoConfig,
    DemoRuntimeBridge,
)

_STATIC_DIR = Path(__file__).resolve().parent / "static"


class DemoBridgeProtocol(Protocol):
    async def open(self) -> None: ...
    async def close(self) -> None: ...
    def config(self) -> DemoConfig: ...
    async def list_activities(self, user_id: str) -> list[dict[str, Any]]: ...
    async def get_activity_bundle(self, user_id: str, activity_id: str) -> dict[str, Any]: ...
    def stream_chat(
        self,
        *,
        user_id: str,
        activity_id: str,
        user_message: str,
        allow_commit: bool = False,
    ) -> AsyncIterator[dict[str, Any]]: ...
    def stream_selection(
        self,
        *,
        user_id: str,
        activity_id: str,
        request_id: str,
        selection_id: str,
        candidate_ids: list[str],
        allow_commit: bool = False,
    ) -> AsyncIterator[dict[str, Any]]: ...
    async def cancel_request(self, *, user_id: str, request_id: str) -> dict[str, Any]: ...


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: str = Field(min_length=1)
    activity_id: str = Field(min_length=1)
    user_message: str = Field(min_length=1)
    allow_commit: bool = False


class SelectionSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: str = Field(min_length=1)
    activity_id: str = Field(min_length=1)
    request_id: str = Field(min_length=1)
    selection_id: str = Field(min_length=1)
    candidate_ids: list[str] = Field(min_length=1)
    allow_commit: bool = False


class CancelRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: str = Field(min_length=1)
    request_id: str = Field(min_length=1)


def _sse_line(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def create_app(bridge: DemoBridgeProtocol | None = None) -> FastAPI:
    """테스트 시 대역 브리지를 주입할 수 있도록 FastAPI 앱을 조립한다."""
    managed = bridge is None
    active_bridge: DemoBridgeProtocol | None = bridge

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        nonlocal active_bridge
        if managed:
            active_bridge = DemoRuntimeBridge.from_env()
            await active_bridge.open()
        try:
            yield
        finally:
            if managed and active_bridge is not None:
                await active_bridge.close()

    app = FastAPI(title="Folioo Experience Agent Dev Demo", lifespan=lifespan)
    app.mount("/static", StaticFiles(directory=str(_STATIC_DIR)), name="static")

    def get_bridge() -> DemoBridgeProtocol:
        if active_bridge is None:
            raise HTTPException(status_code=503, detail="데모 브리지가 초기화되지 않았습니다.")
        return active_bridge

    @app.get("/")
    async def index() -> FileResponse:
        return FileResponse(_STATIC_DIR / "index.html")

    @app.get("/api/config")
    async def get_config() -> dict[str, Any]:
        cfg = get_bridge().config()
        return {
            "default_user_id": cfg.default_user_id,
            "default_activity_id": cfg.default_activity_id,
            "developer": cfg.developer,
            "commit_available": cfg.commit_available,
        }

    @app.get("/api/activities")
    async def list_activities(user_id: str = Query(..., min_length=1)) -> dict[str, Any]:
        try:
            items = await get_bridge().list_activities(user_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None
        return {"activities": items}

    @app.get("/api/activity")
    async def get_activity(
        user_id: str = Query(..., min_length=1),
        activity_id: str = Query(..., min_length=1),
    ) -> dict[str, Any]:
        try:
            return await get_bridge().get_activity_bundle(user_id, activity_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None
        except (SessionNotFoundError, MapNotInitializedError):
            raise HTTPException(
                status_code=404, detail="해당 사용자의 활동을 찾을 수 없습니다."
            ) from None

    @app.post("/api/chat")
    async def post_chat(body: ChatRequest) -> StreamingResponse:
        target = get_bridge()

        async def event_stream() -> AsyncIterator[str]:
            try:
                async for event in target.stream_chat(
                    user_id=body.user_id,
                    activity_id=body.activity_id,
                    user_message=body.user_message,
                    allow_commit=body.allow_commit,
                ):
                    yield _sse_line(event)
            except ValueError as exc:
                yield _sse_line({"event": "error", "message": str(exc)})
            except (SessionNotFoundError, MapNotInitializedError):
                yield _sse_line(
                    {"event": "error", "message": "해당 사용자의 활동을 찾을 수 없습니다."}
                )
            except Exception:
                yield _sse_line(
                    {"event": "error", "message": "요청 처리 중 내부 오류가 발생했습니다."}
                )

        return StreamingResponse(event_stream(), media_type="text/event-stream")

    @app.post("/api/selection")
    async def post_selection(body: SelectionSubmitRequest) -> StreamingResponse:
        target = get_bridge()

        async def event_stream() -> AsyncIterator[str]:
            try:
                async for event in target.stream_selection(
                    user_id=body.user_id,
                    activity_id=body.activity_id,
                    request_id=body.request_id,
                    selection_id=body.selection_id,
                    candidate_ids=body.candidate_ids,
                    allow_commit=body.allow_commit,
                ):
                    yield _sse_line(event)
            except ValueError as exc:
                yield _sse_line({"event": "error", "message": str(exc)})
            except (SessionNotFoundError, MapNotInitializedError):
                yield _sse_line(
                    {"event": "error", "message": "대기 중인 선택 요청을 찾을 수 없습니다."}
                )
            except Exception:
                yield _sse_line(
                    {"event": "error", "message": "선택 제출 중 내부 오류가 발생했습니다."}
                )

        return StreamingResponse(event_stream(), media_type="text/event-stream")

    @app.post("/api/cancel")
    async def post_cancel(body: CancelRequest) -> dict[str, Any]:
        try:
            return await get_bridge().cancel_request(
                user_id=body.user_id, request_id=body.request_id
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None

    return app


def main() -> None:
    port = int(os.getenv("DEMO_PORT", "8090"))
    uvicorn.run(create_app(), host="127.0.0.1", port=port, log_level="info")


if __name__ == "__main__":
    main()
