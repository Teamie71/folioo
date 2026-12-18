"""프로그램 설명: 서비스 AgentRuntime을 실행하는 로컬 Studio 진입점

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 동일 Runtime·실제 활동/대화·실행 결과 표시, 중단 요청 정리·실행 ID 필수·개발자 태그, 화면 입력 사용자·활동 선택·동일 소유권의 만료 취소 정리와 ID 정규화 [FO-247] |
| 2026.12.18 | 최진혁 | 파일 조회 도구(file_lookup)·활동 첨부 목록 연결 [FO-248] |

DB는 서버 설정으로 고정하고 사용자·활동은 화면 입력이 없으면 서버 설정값을 쓴다.
활동 소유자를 DB를 쓰기 전에 확인한다. import 시에는 연결하지 않으며 자동 DDL은 없다.
Studio 서버는 로컬에서만 실행한다. 이 모듈은 HTTP 서비스에서 import하지 않는다.
"""

import logging
import os
import re
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass
from uuid import NAMESPACE_URL, UUID, uuid5

import asyncpg
from langchain_core.callbacks import AsyncCallbackHandler
from langchain_core.messages import messages_to_dict
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ConfigDict, Field, JsonValue, field_validator

from common.checkpointer.factory import _validate_schema
from features.experience_agent.integrations.files.catalog import ActivityFileRepository
from features.experience_agent.integrations.map_reader import ExperienceMapRepository
from features.experience_agent.runtime import AgentRuntime
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.turns import TurnInput
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.file_lookup import build_file_lookup

logger = logging.getLogger(__name__)


def _positive_id(value: str, label: str) -> str:
    """DB 정수 ID로 바꿀 수 있는 양의 십진 문자열만 받는다."""
    value = value.strip()
    if not value.isascii() or not value.isdecimal() or int(value) <= 0:
        raise ValueError(f"{label}는 양의 십진 문자열이어야 합니다.")
    return str(int(value))


class StudioInput(BaseModel):
    """사용자 문장과, 서버 설정 대신 쓸 테스트 사용자·활동(선택)을 입력한다."""

    model_config = ConfigDict(extra="forbid")
    user_message: str
    user_id: str | None = Field(default=None, description="비우면 STUDIO_USER_ID")
    activity_id: str | None = Field(default=None, description="비우면 STUDIO_ACTIVITY_ID")

    @field_validator("user_message")
    @classmethod
    def require_message(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("확인할 사용자 요청을 입력해주세요.")
        return value

    @field_validator("user_id", "activity_id", mode="before")
    @classmethod
    def normalize_id(cls, value: object) -> str | None:
        # 화면에서 따옴표 없이 숫자로 입력해도 받는다. 빈 값은 서버 설정을 쓴다.
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        if isinstance(value, int) and not isinstance(value, bool):
            value = str(value)
        if not isinstance(value, str):
            raise ValueError("ID는 숫자로 입력해주세요.")
        return _positive_id(value, "Studio 사용자·활동 ID")


class StudioOutput(BaseModel):
    """내부 실행권·연결 정보를 제외하고 확인에 필요한 값만 노출한다."""

    status: str = "not_started"
    user_id: str | None = None
    activity_id: str | None = None
    phase: str | None = None
    request_id: str | None = None
    session_id: str | None = None
    activity: dict[str, JsonValue] | None = None
    context_messages: list[dict[str, JsonValue]] = Field(default_factory=list)
    final_responses: list[str] = Field(default_factory=list)
    tool_messages: list[dict[str, JsonValue]] = Field(default_factory=list)
    model_calls: int = 0
    tool_calls: int = 0
    executed_nodes: list[str] = Field(default_factory=list)
    code: str | None = None


class StudioState(StudioOutput):
    user_message: str = ""


@dataclass(frozen=True)
class StudioSettings:
    database_url: str
    checkpoint_database_url: str
    user_id: str | None = None
    activity_id: str | None = None

    @classmethod
    def from_env(cls) -> "StudioSettings":
        names = ("STUDIO_DATABASE_URL", "STUDIO_CHECKPOINT_DATABASE_URL")
        urls = [os.getenv(name, "").strip() for name in names]
        missing = [name for name, value in zip(names, urls, strict=True) if not value]
        if missing:
            raise ValueError(
                f"Studio 설정이 비어 있습니다: {', '.join(missing)}. "
                "apps/ai/.env에 넣고 Studio 서버를 다시 시작하세요."
            )
        # 사용자·활동은 화면 입력이 없을 때 쓰는 기본값이라 비워 둘 수 있다.
        ids = [
            _positive_id(value, "Studio 사용자·활동 ID") if value else None
            for value in (
                os.getenv("STUDIO_USER_ID", "").strip(),
                os.getenv("STUDIO_ACTIVITY_ID", "").strip(),
            )
        ]
        return cls(*urls, *ids)


@dataclass(frozen=True)
class StudioRuntime:
    runtime: AgentRuntime
    user_id: str | None = None
    activity_id: str | None = None


@asynccontextmanager
async def open_studio_runtime() -> AsyncIterator[StudioRuntime]:
    """서비스 전역 연결을 바꾸지 않고 명시된 테스트 범위의 연결을 열고 닫는다."""
    settings = StudioSettings.from_env()
    async with asyncpg.create_pool(
        settings.database_url,
        min_size=1,
        max_size=3,
        statement_cache_size=0,
    ) as pool:
        async with AsyncConnectionPool(
            settings.checkpoint_database_url,
            min_size=1,
            max_size=3,
            kwargs={"autocommit": True, "prepare_threshold": 0},
        ) as checkpoint_pool:
            await _validate_schema(checkpoint_pool)
            yield StudioRuntime(
                AgentRuntime(
                    ExperienceRepository(pool),
                    ExperienceMapRepository(pool),
                    AsyncPostgresSaver(checkpoint_pool),
                    # 파일 조회는 백엔드 resolve(MAIN_BACKEND_URL·API 키)와 GCS 다운로드를 사용한다.
                    tools=ToolRegistry({"file_lookup": build_file_lookup(pool)}),
                    file_catalog=ActivityFileRepository(pool),
                ),
                settings.user_id,
                settings.activity_id,
            )


class _NodeObserver(AsyncCallbackHandler):
    """실제 실행된 노드 이름만 전달하고 원문·실행권은 별도 이벤트에 복제하지 않는다."""

    def __init__(self, writer):
        self.nodes: list[str] = []
        self._running: dict[UUID, str] = {}
        self._writer = writer

    async def on_chain_start(self, serialized, inputs, *, run_id, **kwargs):
        name = kwargs.get("name")
        if name in {"reserve_model", "agent", "reserve_tool", "tools", "finalize"}:
            self._running[run_id] = name

    async def on_chain_end(self, outputs, *, run_id, **kwargs):
        if name := self._running.pop(run_id, None):
            self.nodes.append(name)
            self._writer({"event": "runtime_node_completed", "node": name})


def _request_id(config: RunnableConfig) -> UUID:
    """같은 실행의 재시도가 새 요청이 되지 않도록 Agent Server의 요청 식별값으로 만든다."""
    # Agent Server는 run 생성 시 이 값을 저장하고 재시도에도 그대로 전달한다.
    key = config.get("configurable", {}).get("langgraph_request_id")
    if not key:
        raise ValueError("Studio 실행 식별값(langgraph_request_id)을 확인하지 못했습니다.")
    return uuid5(NAMESPACE_URL, f"folioo-studio:{key}")


# 팀이 같은 LangSmith 에이전트·환경을 공유하므로 실행 기록을 개발자별로 구분한다.
_DEVELOPER_PATTERN = re.compile(r"[a-z][a-z0-9-]{0,39}")


def _developer_name(value: str | None) -> str | None:
    """태그에 넣을 수 있는 이름(영문 소문자로 시작, 소문자·숫자·하이픈 40자 이내)만 받는다."""
    name = (value or "").strip()
    return name if _DEVELOPER_PATTERN.fullmatch(name) else None


def build_studio_graph(
    *,
    runtime_provider: Callable[
        [], AbstractAsyncContextManager[StudioRuntime]
    ] = open_studio_runtime,
    developer: str | None = None,
):
    """표시용 그래프는 공통 Runtime을 호출하며 실행·복구 엔진을 따로 구현하지 않는다."""
    name = _developer_name(developer if developer is not None else os.getenv("STUDIO_DEVELOPER"))
    tags = ["local-test", f"developer:{name}"] if name else ["local-test"]
    metadata = {"developer": name} if name else {}

    async def run_agent(value: StudioInput, config: RunnableConfig) -> dict:
        if name is None:
            raise ValueError(
                "STUDIO_DEVELOPER에 본인 이름(영문 소문자로 시작, 소문자·숫자·하이픈)을 "
                "설정하고 Studio 서버를 다시 시작하세요."
            )
        request_id = _request_id(config)
        async with runtime_provider() as binding:
            runtime = binding.runtime
            user_id = value.user_id or binding.user_id
            activity_id = value.activity_id or binding.activity_id
            if not user_id or not activity_id:
                raise ValueError(
                    "테스트 사용자·활동이 없습니다. 입력에 user_id·activity_id를 넣거나 "
                    ".env에 STUDIO_USER_ID·STUDIO_ACTIVITY_ID를 설정하세요."
                )
            # 활동이 그 사용자 것인지 먼저 확인한다. 잘못된 짝으로 세션을 생성하지 않는다.
            await runtime.map_reader.get_current_activity(user_id, activity_id)
            session = await runtime.repository.sessions.get_or_create_session(
                user_id,
                activity_id,
            )
            turn = TurnInput(
                user_id=user_id,
                activity_id=activity_id,
                session_id=UUID(session.session_id),
                request_id=request_id,
                user_message=value.user_message,
            )
            observer = _NodeObserver(get_stream_writer())
            # 같은 그래프의 callback만 추가한다. 실행권 검사를 생략하거나 도구를 대체하지 않는다.
            runtime.graph = runtime.graph.with_config(
                callbacks=[observer],
                tags=tags,
                metadata={**metadata, "studio_user_id": user_id, "studio_activity_id": activity_id},
            )

            async def release_cancelled(claimed_turn: TurnInput, owner: UUID) -> None:
                # 이 호출이 직접 확보한 실행권으로만 요청을 정리한다.
                result = await runtime.repository.turns.fail_cancelled_turn(
                    claimed_turn.user_id,
                    str(claimed_turn.session_id),
                    str(claimed_turn.request_id),
                    owner_token=str(owner),
                )
                if result is None:
                    logger.warning("중단 요청을 정리하지 못했습니다: 실행권이 변경되었거나 종료됨")

            result = await runtime.run(turn, on_cancel_claimed=release_cancelled)
            state = result.state
            output = StudioOutput(
                status=result.status,
                user_id=user_id,
                activity_id=activity_id,
                phase=state.phase if state else None,
                request_id=str(turn.request_id),
                session_id=str(turn.session_id),
                activity=state.activity.model_dump(mode="json") if state else None,
                context_messages=messages_to_dict(list(result.context.messages))
                if result.context
                else [],
                final_responses=list(result.message.ai_responses) if result.message else [],
                tool_messages=list(state.tool_messages) if state else [],
                model_calls=state.model_calls if state else 0,
                tool_calls=state.tool_calls if state else 0,
                executed_nodes=observer.nodes,
                code=result.code,
            )
            return output.model_dump(mode="json")

    builder = StateGraph(StudioState, input_schema=StudioInput, output_schema=StudioOutput)
    builder.add_node("agent_runtime", run_agent, input_schema=StudioInput)
    builder.add_edge(START, "agent_runtime")
    builder.add_edge("agent_runtime", END)
    return builder.compile().with_config(tags=tags, metadata=metadata)


graph = build_studio_graph()
