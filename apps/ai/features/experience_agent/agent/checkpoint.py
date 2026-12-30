"""프로그램 설명: 요청별 진행 상태(checkpoint)를 읽고 이어서 실행해도 되는지 확인

상태를 읽기만 한다. 이 조회만으로 실행을 다시 시작하거나 실행권을 새로 주지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.30 | 최진혁 | 채널을 남기기 전에 저장한 카카오 요청도 이어받도록 수정 [FO-281] |
"""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal, Protocol
from uuid import UUID

from langchain_core.runnables import RunnableConfig
from langgraph.types import StateSnapshot
from pydantic import ValidationError

from features.experience_agent.agent.context import (
    ActiveWork,
    AttachmentReference,
    ContextRequest,
    CurrentActivity,
    load_active_work,
)
from features.experience_agent.agent.state import AgentState
from features.experience_agent.storage import ExperienceRepository

RecoveryStatus = Literal[
    "missing",
    "ready",
    "awaiting_input",
    "finalize_required",
    "commit_check_required",
    "not_found",
    "closed",
    "cancelled",
    "ownership_lost",
    "lease_expired",
    "stale_activity",
    "invalid",
]


class CheckpointGraph(Protocol):
    """실행 없이 상태만 읽는 compiled LangGraph 인터페이스."""

    async def aget_state(self, config: RunnableConfig) -> StateSnapshot: ...


@dataclass(frozen=True)
class CheckpointRecovery:
    """조회 결과일 뿐 실행권을 발급하거나 자동 재실행하지 않는다."""

    status: RecoveryStatus
    state: AgentState | None = None
    config: RunnableConfig | None = None
    next_nodes: tuple[str, ...] = ()
    active_work: tuple[ActiveWork, ...] = ()


def checkpoint_config(request: ContextRequest) -> RunnableConfig:
    """서버가 확인한 소속으로 thread_id를 만들며 외부 checkpoint ID는 받지 않는다."""
    thread_id = (
        f"experience-agent:v1:{request.user_id}:{request.activity_id}:"
        f"{request.session_id}:{request.request_id}"
    )
    return {"configurable": {"thread_id": thread_id, "checkpoint_ns": ""}}


def load_saved_state(values: object, request: ContextRequest) -> AgentState:
    """저장된 상태를 읽는다. 채널을 남기기 전에 저장한 기록은 원래 요청의 채널로 채운다."""
    state = AgentState.model_validate(values)
    if "channel" in state.request.model_fields_set:
        return state
    saved = state.request.model_copy(update={"channel": request.channel})
    return state.model_copy(update={"request": saved})


async def load_turn_checkpoint(
    graph: CheckpointGraph,
    repository: ExperienceRepository,
    *,
    request: ContextRequest,
    activity: CurrentActivity,
    owner_token: UUID,
    now: datetime | None = None,
) -> CheckpointRecovery:
    """현재 DB 상태를 우선하고 최신 checkpoint만 읽으며 도구·commit은 실행하지 않는다."""
    if (activity.user_id, activity.activity_id) != (request.user_id, request.activity_id):
        raise ValueError("현재 요청과 활동 소속이 일치하지 않습니다.")
    if not isinstance(owner_token, UUID):
        raise ValueError("호출자가 확보한 실행권 UUID가 필요합니다.")
    checked_at = now or datetime.now(UTC)
    if checked_at.tzinfo is None or checked_at.utcoffset() is None:
        raise ValueError("현재 시각에는 시간대가 필요합니다.")

    async def check_request() -> RecoveryStatus | None:
        session = await repository.sessions.get_session(request.user_id, str(request.session_id))
        row = await repository.requests.get_request(request.user_id, str(request.request_id))
        if session is None or row is None or session.block_id != request.activity_id:
            return "not_found"
        if row.session_id != str(request.session_id):
            return "not_found"
        if row.status != "running":
            return "closed"
        if row.cancel_requested:
            return "cancelled"
        if row.owner_token != str(owner_token):
            return "ownership_lost"
        current_time = now or datetime.now(UTC)
        if row.lease_expires_at is None or row.lease_expires_at <= current_time:
            return "lease_expired"
        return None

    blocked = await check_request()
    if blocked is not None:
        return CheckpointRecovery(blocked)
    config = checkpoint_config(request)
    try:
        snapshot = await graph.aget_state(config)
    except ValidationError:
        # LangGraph가 다음 노드 입력을 준비하며 상태를 먼저 검증하는 경우도 포함한다.
        return CheckpointRecovery("invalid")
    # checkpoint 조회 중 삭제·완료·취소된 요청도 복구하지 않는다.
    blocked = await check_request()
    if blocked is not None:
        return CheckpointRecovery(blocked)
    if not snapshot.values:
        return CheckpointRecovery("missing")
    try:
        state = load_saved_state(snapshot.values, request)
    except (ValidationError, TypeError):
        return CheckpointRecovery("invalid")
    row = await repository.requests.get_request(request.user_id, str(request.request_id))
    message = await repository.messages.get_message(
        request.user_id, str(request.session_id), str(request.request_id)
    )
    if row is None or message is None:
        return CheckpointRecovery("not_found")
    try:
        attachments = tuple(
            AttachmentReference.model_validate(item) for item in message.attachments
        )
    except ValidationError:
        return CheckpointRecovery("invalid")
    if (
        state.request != request
        or row.request_hash != state.request_hash
        or message.id != request.message_id
        or message.user_message != request.user_message
        or attachments != request.attachments
        or message.status != "running"
        or row.base_activity_version != state.activity.activity_version
        or row.base_map_version != state.activity.map_version
    ):
        return CheckpointRecovery("invalid")
    blocked = await check_request()
    if blocked is not None:
        return CheckpointRecovery(blocked)
    saved_config = snapshot.config.get("configurable", {})
    if (
        saved_config.get("thread_id") != config["configurable"]["thread_id"]
        or saved_config.get("checkpoint_ns", "") != ""
        or not saved_config.get("checkpoint_id")
    ):
        return CheckpointRecovery("invalid")
    # checkpoint_id를 지정하면 복구가 아닌 과거 시점 재생이 되어 성공한 pending write도
    # 다시 실행할 수 있다. 정상 복구는 항상 최신 thread와 기존 실행권으로 수행한다.
    resume_config: RunnableConfig = {"configurable": dict(config["configurable"])}
    # HTTP 요청 직전 저장한 상태는 응답 유실 가능성이 있으므로 버전이 바뀌어도 결과부터 확인한다.
    if state.commit_request is not None or state.commit_result is not None:
        return CheckpointRecovery("commit_check_required", state, resume_config)
    if state.activity.activity_version != activity.activity_version:
        return CheckpointRecovery("stale_activity")
    active_work = tuple(
        load_active_work(request, activity, state.active_work, now=now or datetime.now(UTC))
    )
    state = state.model_copy(update={"active_work": active_work})
    if state.phase == "awaiting_input":
        if not any(item.kind in ("question", "selection") for item in active_work):
            return CheckpointRecovery("invalid")
        return CheckpointRecovery(
            "awaiting_input", state, resume_config, snapshot.next, active_work
        )
    if not snapshot.next or state.phase == "finished":
        if not state.final_responses:
            return CheckpointRecovery("invalid")
        return CheckpointRecovery("finalize_required", state, resume_config)
    return CheckpointRecovery("ready", state, resume_config, snapshot.next, active_work)
