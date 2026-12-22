"""프로그램 설명: 로컬 데모 서버와 AgentRuntime을 연결하는 브리지

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | Studio 설정·동일 AgentRuntime 기반 활동 조회·채팅·선택 제출·취소 브리지 구현 [FO-253] |
| 2026.12.22 | 최진혁 | 실제 저장 가능 여부를 MAIN_BACKEND_API_KEY로 확인 [FO-253] |
| 2026.12.22 | 최진혁 | 전체 대화 페이지 조회와 스트림 종료 시 실행 작업 정리 [FO-253] |
| 2026.12.22 | 최진혁 | 저장 중 연결 종료와 선택 제출 중단을 실행기의 취소 신호로 처리 [FO-253] |
| 2026.12.22 | 최진혁 | 같은 선택 요청의 동시 연결을 차단해 다른 실행의 중단 방지 [FO-253] |

서비스 코드(`features/`)를 복제하지 않고 `assembly.build_agent_runtime()`을 그대로 사용한다.
로컬 개발·시연 전용이며 HTTP 서비스나 Docker 이미지에서 import하지 않는다.
"""

import asyncio
import logging
import os
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import asyncpg
from dotenv import load_dotenv
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool

from common.checkpointer.factory import _validate_schema
from features.experience_agent.assembly import build_agent_runtime
from features.experience_agent.errors import MapNotInitializedError, SessionNotFoundError
from features.experience_agent.integrations.backend import ExperienceMapMainClient
from features.experience_agent.integrations.files.catalog import ActivityFileRepository
from features.experience_agent.integrations.map_reader import ExperienceMapRepository
from features.experience_agent.progress import STEP_PHRASES, StepName, StepStatus
from features.experience_agent.runtime import AgentRunResult, AgentRuntime
from features.experience_agent.state import SourceEvidence
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.turns import TurnInput, stored_turn
from features.experience_agent.studio import StudioSettings, _developer_name
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission

logger = logging.getLogger(__name__)

_AI_ROOT = Path(__file__).resolve().parents[3]
_DEFAULT_MESSAGE_LIMIT = 50
_DEFAULT_ATTACHMENT_LIMIT = 50


def load_demo_env() -> None:
    """apps/ai/.env를 불러오되 이미 지정된 환경변수는 덮어쓰지 않는다."""
    env_path = _AI_ROOT / ".env"
    if env_path.is_file():
        load_dotenv(env_path, override=False)


def _positive_id(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned.isascii() or not cleaned.isdecimal() or int(cleaned) <= 0:
        raise ValueError(f"{label}는 양의 정수 문자열이어야 합니다.")
    return str(int(cleaned))


@dataclass(frozen=True)
class DemoConfig:
    """클라이언트에 안전하게 노출할 기본 설정(DB URL·키는 제외)."""

    default_user_id: str | None
    default_activity_id: str | None
    developer: str | None
    commit_available: bool


class DemoRuntimeBridge:
    """로컬 데모 전용 DB 풀·체크포인터·실행 중 태스크를 관리한다."""

    def __init__(self, settings: StudioSettings, *, developer: str | None = None) -> None:
        self._settings = settings
        self._developer = _developer_name(
            developer if developer is not None else os.getenv("STUDIO_DEVELOPER")
        )
        self._pool: asyncpg.Pool | None = None
        self._checkpoint_pool: AsyncConnectionPool | None = None
        self._active_tasks: dict[str, asyncio.Task[Any]] = {}
        self._active_runtimes: dict[str, AgentRuntime] = {}
        self._stop_tasks: dict[str, asyncio.Task[Any]] = {}
        self._selection_connections: set[str] = set()

    @classmethod
    def from_env(cls) -> "DemoRuntimeBridge":
        load_demo_env()
        return cls(StudioSettings.from_env())

    async def open(self) -> None:
        """명시된 Studio DB·체크포인터 연결만 열고 스키마를 확인한다(자동 DDL 없음)."""
        if self._pool is not None:
            return
        self._pool = await asyncpg.create_pool(
            self._settings.database_url,
            min_size=1,
            max_size=5,
            statement_cache_size=0,
        )
        self._checkpoint_pool = AsyncConnectionPool(
            self._settings.checkpoint_database_url,
            min_size=1,
            max_size=5,
            open=False,
            kwargs={"autocommit": True, "prepare_threshold": 0},
        )
        await self._checkpoint_pool.open()
        await _validate_schema(self._checkpoint_pool)

    async def close(self) -> None:
        """진행 중 태스크를 정리하고 DB·체크포인터 풀을 닫는다."""
        tasks = list(self._active_tasks.values()) + list(self._stop_tasks.values())
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._active_tasks.clear()
        self._active_runtimes.clear()
        self._stop_tasks.clear()
        self._selection_connections.clear()
        if self._checkpoint_pool is not None:
            await self._checkpoint_pool.close()
            self._checkpoint_pool = None
        if self._pool is not None:
            await self._pool.close()
            self._pool = None

    def _require_pools(self) -> tuple[asyncpg.Pool, AsyncConnectionPool]:
        if self._pool is None or self._checkpoint_pool is None:
            raise RuntimeError("데모 DB 연결이 아직 열리지 않았습니다.")
        return self._pool, self._checkpoint_pool

    def config(self) -> DemoConfig:
        main_url = os.getenv("MAIN_BACKEND_URL", "").strip()
        api_key = os.getenv("MAIN_BACKEND_API_KEY", "").strip()
        return DemoConfig(
            default_user_id=self._settings.user_id,
            default_activity_id=self._settings.activity_id,
            developer=self._developer,
            commit_available=bool(main_url and api_key),
        )

    def _build_runtime(self, *, allow_commit: bool) -> AgentRuntime:
        pool, checkpoint_pool = self._require_pools()
        committer = ExperienceMapMainClient() if allow_commit else None
        return build_agent_runtime(
            pool,
            AsyncPostgresSaver(checkpoint_pool),
            committer=committer,
        )

    def _track_runner(
        self, request_id: str, task: asyncio.Task[Any], runtime: AgentRuntime
    ) -> None:
        """스트림이 끊겨도 실행 결과가 확정될 때까지 작업을 추적한다."""
        self._active_tasks[request_id] = task
        self._active_runtimes[request_id] = runtime

        def done(completed: asyncio.Task[Any]) -> None:
            if self._active_tasks.get(request_id) is completed:
                self._active_tasks.pop(request_id, None)
                self._active_runtimes.pop(request_id, None)
            if not completed.cancelled():
                error = completed.exception()
                if error is not None:
                    logger.error("데모 요청 실행 실패", exc_info=error)

        task.add_done_callback(done)

    def _schedule_stop(
        self, runtime: AgentRuntime, user_id: str, request_id: str, task: asyncio.Future[Any]
    ) -> None:
        """요청이 선저장되는 경합을 포함해 중단 표시와 선택 대기 종료를 처리한다."""
        if request_id in self._stop_tasks:
            return

        async def stop() -> None:
            try:
                while True:
                    if await runtime.repository.requests.request_cancellation(user_id, request_id):
                        break
                    if task.done():
                        break
                    await asyncio.wait({task}, timeout=0.1)
                await asyncio.wait({task})
                # 선택 제출이 확보 직전 멈췄다면 대기 상태를 안전하게 닫는다.
                # 저장 요청이 있는 checkpoint는 cancel_waiting이 닫지 않는다.
                if await runtime.cancel_waiting(user_id, request_id):
                    return
                # 저장 결과가 불명확하거나 선택 확보가 중단된 요청은 실행권 만료 후
                # 기존 복구 절차로 확인한다. 저장 요청은 다시 보내지 않는다.
                while True:
                    row = await runtime.repository.requests.get_request(user_id, request_id)
                    if row is None or row.status != "running" or row.lease_expires_at is None:
                        return
                    delay = (row.lease_expires_at - datetime.now(UTC)).total_seconds()
                    if delay <= 0:
                        await runtime.settle_expired(user_id, request_id)
                        return
                    await asyncio.sleep(min(delay + 0.05, 30))
            except Exception:
                logger.exception("연결 종료 후 요청 중단 처리 실패")

        stop_task = asyncio.create_task(stop())
        self._stop_tasks[request_id] = stop_task
        stop_task.add_done_callback(lambda done: self._stop_tasks.pop(request_id, None))

    async def list_activities(self, user_id: str) -> list[dict[str, Any]]:
        """사용자의 경험 활동(level 2 EXPERIENCE) 목록을 조회한다."""
        uid = _positive_id(user_id, "user_id")
        pool, _ = self._require_pools()
        records = await pool.fetch(
            """
            SELECT b.id, b.content, meta.activity_version, b.position
              FROM block b
              JOIN experience_meta meta ON meta.block_id = b.id AND meta.block_kind = b.kind
             WHERE b.user_id = $1 AND b.level = 2 AND b.kind = 'EXPERIENCE'
             ORDER BY b.position ASC, b.id ASC
            """,
            int(uid),
        )
        return [
            {
                "activity_id": str(row["id"]),
                "name": row["content"] or "(이름 없음)",
                "activity_version": int(row["activity_version"]),
            }
            for row in records
        ]

    async def get_activity_bundle(self, user_id: str, activity_id: str) -> dict[str, Any]:
        """활동 트리·첨부 목록·대화 이력·대기 중 선택을 읽기 전용으로 묶어 반환한다."""
        uid = _positive_id(user_id, "user_id")
        aid = _positive_id(activity_id, "activity_id")
        pool, _ = self._require_pools()
        map_repo = ExperienceMapRepository(pool)
        snapshot = await map_repo.get_activity_snapshot(uid, aid)

        catalog = ActivityFileRepository(pool)
        try:
            file_page = await catalog.search_activity_files(
                user_id=int(uid),
                activity_id=int(aid),
                query=None,
                limit=_DEFAULT_ATTACHMENT_LIMIT,
                offset=0,
            )
            attachments = [
                {
                    "attachment_id": str(item.attachment_id),
                    "filename": item.filename,
                    "content_type": item.content_type,
                    "size_bytes": item.size_bytes,
                    "status": item.status,
                    "readable": item.readable,
                    "attached_at": item.attached_at.isoformat(),
                }
                for item in file_page.files
            ]
        except Exception:
            logger.warning("활동 첨부 목록 조회 실패", exc_info=True)
            attachments = []

        session_row = await pool.fetchrow(
            """
            SELECT session_id
              FROM ai_experience_session
             WHERE user_id = $1 AND block_id = $2
            """,
            int(uid),
            int(aid),
        )
        session_id = str(session_row["session_id"]) if session_row else None
        messages: list[dict[str, Any]] = []
        pending_selection: dict[str, Any] | None = None
        if session_id is not None:
            repo = ExperienceRepository(pool)
            rows = []
            cursor = None
            while True:
                page, cursor = await repo.messages.list_messages(
                    uid, session_id, cursor=cursor, limit=_DEFAULT_MESSAGE_LIMIT
                )
                rows.extend(page)
                if cursor is None:
                    break
            messages = [
                {
                    "id": row.id,
                    "request_id": row.request_id,
                    "user_message": row.user_message,
                    "ai_responses": list(row.ai_responses),
                    "status": row.status,
                    "can_revert": row.can_revert,
                    "channel": row.channel,
                    "selection_result": row.selection_result,
                    "created_at": row.created_at.isoformat() if row.created_at else None,
                }
                for row in rows
            ]
            # 마지막 진행 중 요청이 선택 대기 상태이면 화면에서 이어 선택할 수 있게 내려준다.
            for row in reversed(rows):
                if row.status in ("pending", "running"):
                    runtime = self._build_runtime(allow_commit=False)
                    event = await runtime.selection_event(
                        uid,
                        row.request_id,
                        verify_sources=self._verify_sources_ok,
                    )
                    if event is not None:
                        pending_selection = event.model_dump(mode="json")
                    break

        return {
            "activity": snapshot.activity.model_dump(mode="json"),
            "blocks": [
                {
                    "block_id": b.block_id,
                    "parent_id": b.parent_id,
                    "level": b.level,
                    "kind": b.kind,
                    "position": b.position,
                    "content": b.content,
                    "placeholder": b.placeholder,
                    "is_text_editable": b.is_text_editable,
                    "is_deletable": b.is_deletable,
                }
                for b in snapshot.blocks
            ],
            "session_id": session_id,
            "messages": messages,
            "attachments": attachments,
            "pending_selection": pending_selection,
        }

    @staticmethod
    async def _verify_sources_ok(sources: tuple[SourceEvidence, ...]) -> bool:
        """로컬 데모에서 대기 중 선택의 원문 접근 확인을 통과시킨다."""
        return True

    async def stream_chat(
        self,
        *,
        user_id: str,
        activity_id: str,
        user_message: str,
        allow_commit: bool = False,
    ) -> AsyncIterator[dict[str, Any]]:
        """AgentRuntime.run()을 실행하고 단계 진행 이벤트와 최종 결과를 순차로 생성한다."""
        uid = _positive_id(user_id, "user_id")
        aid = _positive_id(activity_id, "activity_id")
        text = user_message.strip()
        if not text:
            raise ValueError("메시지를 입력해주세요.")

        runtime = self._build_runtime(allow_commit=allow_commit)
        # DB에 세션을 만들기 전에 활동 소유권을 먼저 확인한다.
        await runtime.map_reader.get_current_activity(uid, aid)
        session = await runtime.repository.sessions.get_or_create_session(uid, aid)
        request_id = uuid4()
        turn = TurnInput(
            user_id=uid,
            activity_id=aid,
            session_id=UUID(session.session_id),
            request_id=request_id,
            user_message=text,
        )

        tags = ["local-demo", f"developer:{self._developer}"] if self._developer else ["local-demo"]
        runtime.graph = runtime.graph.with_config(
            tags=tags,
            metadata={"demo_user_id": uid, "demo_activity_id": aid},
        )

        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()

        async def on_progress(name: StepName, status: StepStatus) -> None:
            await queue.put(
                {
                    "event": "progress",
                    "step": name,
                    "status": status,
                    "phrase": STEP_PHRASES.get(name, name),
                }
            )

        async def runner() -> AgentRunResult:
            try:
                return await runtime.run(
                    turn,
                    progress=on_progress,
                )
            finally:
                await queue.put(None)

        yield {"event": "started", "request_id": str(request_id), "session_id": session.session_id}
        task = asyncio.create_task(runner())
        self._track_runner(str(request_id), task, runtime)
        received_result = False
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield item
            result = await asyncio.shield(task)
            received_result = True
        except asyncio.CancelledError:
            if asyncio.current_task().cancelling():
                raise
            yield {
                "event": "result",
                "status": "failed",
                "code": "cancelled",
                "request_id": str(request_id),
                "session_id": session.session_id,
                "final_responses": ["요청을 중단했어요."],
            }
            return
        finally:
            if not received_result:
                self._schedule_stop(runtime, uid, str(request_id), task)

        payload = await self._serialize_result(
            runtime, uid, aid, str(request_id), session.session_id, result
        )
        yield {"event": "result", **payload}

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
        """대기 중인 경험 복수 선택을 제출하고 이어서 실행한다."""
        uid = _positive_id(user_id, "user_id")
        aid = _positive_id(activity_id, "activity_id")
        runtime = self._build_runtime(allow_commit=allow_commit)
        row = await runtime.repository.requests.get_request(uid, request_id)
        if row is None:
            raise SessionNotFoundError()
        message = await runtime.repository.messages.get_message(uid, row.session_id, request_id)
        turn = stored_turn(row, message) if message is not None else None
        if turn is None or turn.activity_id != aid:
            raise SessionNotFoundError()

        submission = SelectionSubmission(
            selection_id=UUID(selection_id),
            candidate_ids=tuple(candidate_ids),
        )
        # 첫 이벤트를 보내기 전부터 한 연결이 요청을 소유해야 한다. 중복 연결은
        # 독자적인 중단 권한이 없으므로 시작 이벤트나 정리 작업을 만들지 않는다.
        if (
            request_id in self._selection_connections
            or request_id in self._active_tasks
            or request_id in self._stop_tasks
        ):
            raise ValueError("같은 경험 선택 요청이 이미 처리 중입니다. 잠시 기다려 주세요.")
        self._selection_connections.add(request_id)
        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()

        async def on_progress(name: StepName, status: StepStatus) -> None:
            await queue.put(
                {
                    "event": "progress",
                    "step": name,
                    "status": status,
                    "phrase": STEP_PHRASES.get(name, name),
                }
            )

        async def runner() -> AgentRunResult:
            try:
                return await runtime.submit_selection(
                    turn,
                    submission,
                    verify_sources=self._verify_sources_ok,
                    progress=on_progress,
                )
            finally:
                await queue.put(None)

        task: asyncio.Task[AgentRunResult] | None = None
        received_result = False
        try:
            yield {"event": "started", "request_id": request_id, "session_id": row.session_id}
            task = asyncio.create_task(runner())
            self._track_runner(request_id, task, runtime)
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield item
            result = await asyncio.shield(task)
            received_result = True
        except asyncio.CancelledError:
            if asyncio.current_task().cancelling():
                raise
            yield {
                "event": "result",
                "status": "failed",
                "code": "cancelled",
                "request_id": request_id,
                "session_id": row.session_id,
                "final_responses": ["선택 제출을 중단했어요."],
            }
            return
        finally:
            if not received_result:
                if task is None:
                    # 시작 알림 직후 연결이 닫히면 선택 실행은 시작하지 않고 대기를 정리한다.
                    completed = asyncio.get_running_loop().create_future()
                    completed.set_result(None)
                    self._schedule_stop(runtime, uid, request_id, completed)
                else:
                    self._schedule_stop(runtime, uid, request_id, task)
            self._selection_connections.discard(request_id)

        payload = await self._serialize_result(
            runtime, uid, aid, request_id, row.session_id, result
        )
        yield {"event": "result", **payload}

    async def cancel_request(self, *, user_id: str, request_id: str) -> dict[str, Any]:
        """실행 중이거나 선택 대기 중인 요청을 취소한다."""
        uid = _positive_id(user_id, "user_id")
        task = self._active_tasks.get(request_id)
        runtime = self._active_runtimes.get(request_id) or self._build_runtime(allow_commit=False)
        if task is not None and not task.done():
            requested = await runtime.repository.requests.request_cancellation(uid, request_id)
            if requested:
                self._schedule_stop(runtime, uid, request_id, task)
            return {
                "request_id": request_id,
                "cancelled_task": False,
                "stop_requested": requested,
                "closed_waiting": False,
            }
        requested = await runtime.repository.requests.request_cancellation(uid, request_id)
        closed_waiting = await runtime.cancel_waiting(uid, request_id)
        return {
            "request_id": request_id,
            "cancelled_task": False,
            "stop_requested": requested,
            "closed_waiting": closed_waiting,
        }

    async def _serialize_result(
        self,
        runtime: AgentRuntime,
        user_id: str,
        activity_id: str,
        request_id: str,
        session_id: str,
        result: AgentRunResult,
    ) -> dict[str, Any]:
        state = result.state
        selection_event: dict[str, Any] | None = None
        if result.status == "awaiting_input":
            event = await runtime.selection_event(
                user_id, request_id, verify_sources=self._verify_sources_ok
            )
            if event is not None:
                selection_event = event.model_dump(mode="json")

        bundle: dict[str, Any] | None = None
        try:
            bundle = await self.get_activity_bundle(user_id, activity_id)
        except (SessionNotFoundError, MapNotInitializedError):
            bundle = None

        return {
            "status": result.status,
            "code": result.code,
            "detail": result.detail,
            "phase": state.phase if state else None,
            "request_id": request_id,
            "session_id": session_id,
            "final_responses": list(result.message.ai_responses)
            if result.message and result.message.ai_responses
            else (list(state.final_responses) if state else []),
            "draft": state.draft.model_dump(mode="json") if state else None,
            "sources": [s.model_dump(mode="json") for s in state.sources] if state else [],
            "tool_messages": list(state.tool_messages) if state else [],
            "commit_result": state.commit_result.model_dump(mode="json")
            if state and state.commit_result
            else None,
            "model_calls": state.model_calls if state else 0,
            "tool_calls": state.tool_calls if state else 0,
            "selection_event": selection_event,
            "bundle": bundle,
        }
