"""프로그램 설명: 요청 하나를 접수부터 답변 저장까지 처리하는 실행기

사용자 원문을 먼저 저장하고 graph를 실행한 뒤 답변을 저장한다.
재시도, 경험 선택 뒤 이어가기, 취소, 실행 시간이 지난 요청 정리도 맡는다.
인증과 첨부 확인을 마친 서버에서만 호출한다.

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2027.01.02

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.30 | 최진혁 | 고르지 않고 시간이 지난 선택인지 확인하기 추가 [FO-281] |
| 2026.12.29 | 최진혁 | 카카오에 선택 목록을 보내지 못한 요청을 실패로 닫기 추가 [FO-281] |
| 2026.12.28 | 최진혁 | 실행 확인을 한 번의 조회로 합치고 겹치는 확인 제거, 단계별 시간 기록 [FO-280] |
| 2026.12.23 | 최진혁 | 말뜻 판단 모델 공개, 멈춘 선택을 이어 실행하지 않고 닫는 정리 추가 [FO-258] |
| 2026.12.22 | 최진혁 | 맵을 확인하지 않은 답을 LLM으로 확인하도록 연결 [FO-256] |
| 2027.01.02 | 이상우 | 저장 성공한 작업과 인용이 연결될 때만 판단 근거 안내 [FO-293] |
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal, Protocol
from uuid import UUID

from langchain_core.runnables import Runnable, RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from pydantic import JsonValue

from common.llm.client import get_experience_map_llm
from features.experience_agent.agent.agent import (
    AgentExecutionContext,
    ExecutionStoppedError,
    build_context_budget,
)
from features.experience_agent.agent.checkpoint import checkpoint_config, load_turn_checkpoint
from features.experience_agent.agent.commit import CommitUnknownError, MapCommitter, confirm_commit
from features.experience_agent.agent.context import (
    AgentContext,
    ContextBudgetExceededError,
    CurrentActivity,
    SessionLinkError,
    TokenCounter,
    build_agent_context,
    conservative_token_count,
    load_active_work,
    load_recent_turns,
)
from features.experience_agent.agent.explanation import with_experience_explanation
from features.experience_agent.agent.graph import build_agent_graph
from features.experience_agent.agent.progress import Progress
from features.experience_agent.agent.state import AgentState, SourceEvidence, create_initial_state
from features.experience_agent.agent.timing import measure, timed_turn
from features.experience_agent.config import AgentExecutionSettings, load_execution_settings
from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.files.catalog import ActivityFilePage
from features.experience_agent.integrations.map.map_reader import ExperienceMapRepository
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.models import MessageRow, RequestRow
from features.experience_agent.storage.requests import ClaimOutcome, LeaseRenewer
from features.experience_agent.storage.turns import TurnInput, TurnStartResult, stored_turn
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
    selection_result,
)
from features.experience_agent.tools.experience_organize.selection.selection_resume import (
    overlapping_candidates,
    selection_resume_values,
    waiting_selection,
)
from features.experience_agent.tools.experience_organize.selection.selection_waiting import (
    _selection_fingerprint,
    claim_waiting_selection,
    load_waiting_selection,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    build_selected_sources,
)
from features.experience_agent.tools.experience_organize.sources.file_context import (
    SelectedFileContextFetcher,
)
from features.experience_agent.tools.intent import IntentModel

logger = logging.getLogger(__name__)

# Context에 미리 넣는 활동 첨부 수. 더 있으면 search로 찾도록 안내한다.
ACTIVITY_FILE_LIMIT = 20
ALREADY_APPLIED = "이미 맵에 반영된 요청이에요. 다시 실행하지 않았어요."


class ActivityFileCatalog(Protocol):
    async def search_activity_files(
        self, *, user_id: int, activity_id: int, query: str | None, limit: int, offset: int
    ) -> ActivityFilePage: ...


@dataclass(frozen=True)
class AgentRunResult:
    """내부 결과. HTTP/SSE 연결은 별도이며 저장 성공을 추정하지 않는다."""

    status: Literal[
        "completed", "failed", "replay", "running", "retry_required", "awaiting_input", "blocked"
    ]
    request: RequestRow | None = None
    message: MessageRow | None = None
    state: AgentState | None = None
    code: str | None = None
    context: AgentContext | None = None
    # 거절 사유의 추가 정보. 예: 함께 골라야 하는 후보 ID.
    detail: dict[str, JsonValue] | None = None


def _activity_deleted() -> ExecutionStoppedError:
    return ExecutionStoppedError(
        "activity_deleted", "활동이 삭제되었거나 요청 연결이 변경되어 중단했습니다."
    )


class AgentRuntime:
    """인증·첨부 연결을 확인한 서버에서만 호출하며 기존 HTTP 접수 차단은 유지한다."""

    def __init__(
        self,
        repository: ExperienceRepository,
        map_reader: ExperienceMapRepository,
        checkpointer: BaseCheckpointSaver,
        *,
        tools: ToolRegistry | None = None,
        model: Runnable | None = None,
        settings: AgentExecutionSettings | None = None,
        count_tokens: TokenCounter = conservative_token_count,
        file_catalog: ActivityFileCatalog | None = None,
        committer: MapCommitter | None = None,
        expander: SelectedFileContextFetcher | None = None,
        intent: IntentModel | None = None,
    ) -> None:
        self.repository, self.map_reader = repository, map_reader
        self._expander = expander
        self._intent = intent
        self._committer = committer
        self._file_catalog = file_catalog
        self.tools = tools or ToolRegistry()
        self.settings = settings or load_execution_settings()
        self._model, self._count_tokens = model, count_tokens
        self.graph = build_agent_graph(checkpointer)

    @property
    def intent(self) -> IntentModel | None:
        """사용자의 말뜻을 판단하는 모델. 채널도 도구와 같은 모델을 쓴다."""
        return self._intent

    @timed_turn
    async def run(
        self,
        turn: TurnInput,
        *,
        on_cancel_claimed: Callable[[TurnInput, UUID], Awaitable[None]] | None = None,
        progress: Progress | None = None,
    ) -> AgentRunResult:
        """새 요청만 실행하며 선택한 취소 정리는 이 호출이 확보한 실행권에만 적용한다."""
        if on_cancel_claimed is None:
            with measure("begin"):
                started = await self.repository.turns.begin_turn(turn)
        else:
            # 확보 트랜잭션의 커밋 중 취소돼도 실제 확보 여부와 실행권을 확인한다.
            claim_task = asyncio.create_task(self.repository.turns.begin_turn(turn))
            try:
                started = await asyncio.shield(claim_task)
            except asyncio.CancelledError:
                try:
                    started = await self._await_cancelled_task(claim_task)
                    if started.outcome is ClaimOutcome.CLAIMED:
                        await self._cleanup_cancelled(
                            on_cancel_claimed, turn, UUID(started.request.owner_token)
                        )
                except Exception:
                    logger.exception("취소된 요청의 실행권 확보 결과를 확인하지 못했습니다.")
                raise
        if started.outcome is not ClaimOutcome.CLAIMED:
            status = {
                ClaimOutcome.REPLAY: "replay",
                ClaimOutcome.RETRY_REQUIRED: "retry_required",
                ClaimOutcome.SESSION_BUSY: "running",
            }[started.outcome]
            return AgentRunResult(status, started.request, started.message)
        return await self._start(
            turn, started, progress=progress, on_cancel_claimed=on_cancel_claimed
        )

    @timed_turn
    async def retry(self, turn: TurnInput, *, progress: Progress | None = None) -> AgentRunResult:
        """재시도할 수 있는 실패 요청을 다시 실행한다(화면설계서 10-3 다시 시도하기).

        먼저 메인 서버 저장 기록을 확인해 이미 반영됐으면 다시 실행하지 않고 완료한다.
        아니면 이전 실행의 checkpoint를 지우고 저장된 원문·첨부로 처음부터 실행한다.
        """
        started = await self.repository.turns.reopen_turn(
            turn.user_id, str(turn.session_id), str(turn.request_id)
        )
        if started is None:
            return AgentRunResult("blocked", code="retry_not_allowed")
        owner = UUID(started.request.owner_token)
        try:
            if self._committer is not None and started.request.base_activity_version is not None:
                try:
                    found = await self._committer.get_commit(str(turn.request_id))
                except asyncio.CancelledError:
                    raise
                except Exception:
                    raise ExecutionStoppedError(
                        "commit_check_failed",
                        "저장 기록을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
                    ) from None
                if found.committed and found.result is not None:
                    finished = await self.repository.turns.complete_turn(
                        turn.user_id,
                        str(turn.session_id),
                        str(turn.request_id),
                        owner_token=str(owner),
                        ai_responses=[ALREADY_APPLIED],
                        commit_result=found.result,
                    )
                    if finished is None:
                        return AgentRunResult("blocked", code="finalization_rejected")
                    return AgentRunResult("completed", finished.request, finished.message)
            # thread_id는 사용자·활동·세션·요청으로 정해져 TurnInput으로도 만들 수 있다.
            await self.graph.checkpointer.adelete_thread(
                checkpoint_config(turn)["configurable"]["thread_id"]
            )
        except asyncio.CancelledError:
            raise
        except Exception as error:
            return await self._fail(turn, owner, error)
        return await self._start(turn, started, progress=progress)

    async def _start(
        self,
        turn: TurnInput,
        started: TurnStartResult,
        *,
        progress: Progress | None = None,
        on_cancel_claimed: Callable[[TurnInput, UUID], Awaitable[None]] | None = None,
    ) -> AgentRunResult:
        """확보한 요청을 저장된 원문으로 처음부터 실행한다."""
        owner = UUID(started.request.owner_token)
        try:
            with measure("activity_snapshot"):
                snapshot = await self.map_reader.get_activity_snapshot(
                    turn.user_id, turn.activity_id
                )
            if not await self.repository.requests.set_base_versions(
                turn.user_id,
                str(turn.request_id),
                owner_token=str(owner),
                map_version=snapshot.activity.map_version,
                activity_version=snapshot.activity.activity_version,
            ):
                raise ExecutionStoppedError(
                    "execution_unavailable", "요청이 중단되었거나 실행권이 만료되었습니다."
                )
            state = create_initial_state(
                turn, message_id=started.message.id, activity=snapshot.activity
            )
            sources = ()
            if turn.user_message and turn.user_message.strip():
                sources = (
                    SourceEvidence(
                        source_id=f"message:{started.message.id}",
                        kind="message",
                        text=turn.user_message,
                        location={
                            "message_id": started.message.id,
                            "request_id": str(turn.request_id),
                            "activity_id": turn.activity_id,
                        },
                    ),
                )
            state = AgentState.model_validate(
                {
                    **state.checkpoint_values(),
                    "sources": [item.model_dump(mode="json") for item in sources],
                }
            )
            return await self._drive(state, owner, initial=True, progress=progress)
        except asyncio.CancelledError:
            # 서비스 기본 정책은 checkpoint를 남기며, Studio만 확보한 요청을 정리한다.
            if on_cancel_claimed is not None:
                await self._cleanup_cancelled(on_cancel_claimed, turn, owner)
            raise
        except Exception as error:
            try:
                return await self._fail(turn, owner, error)
            except asyncio.CancelledError:
                if on_cancel_claimed is not None:
                    await self._cleanup_cancelled(on_cancel_claimed, turn, owner)
                raise

    @staticmethod
    async def _await_cancelled_task(task: asyncio.Task):
        """반복 취소가 확보·정리 작업을 취소하지 않도록 결과까지 기다린다."""
        while True:
            try:
                return await asyncio.shield(task)
            except asyncio.CancelledError:
                if task.done():
                    return task.result()

    @staticmethod
    async def _cleanup_cancelled(
        callback: Callable[[TurnInput, UUID], Awaitable[None]], turn: TurnInput, owner: UUID
    ) -> None:
        """취소 정리는 별도 작업에서 실행하며 오류가 원래 취소를 덮지 않게 한다."""

        async def invoke_callback() -> None:
            await callback(turn, owner)

        try:
            cleanup = asyncio.create_task(invoke_callback())
            await AgentRuntime._await_cancelled_task(cleanup)
        except Exception:
            logger.exception("중단된 요청을 정리하지 못했습니다.")

    @timed_turn
    async def resume(
        self, turn: TurnInput, *, owner_token: UUID, progress: Progress | None = None
    ) -> AgentRunResult:
        """기존 실행권을 가진 호출자만 명시적으로 복구하며 만료 실행권은 인수하지 않는다."""
        if not isinstance(owner_token, UUID):
            raise ValueError("기존 실행권의 UUID가 필요합니다.")
        request = await self.repository.requests.get_request(turn.user_id, str(turn.request_id))
        message = await self.repository.messages.get_message(
            turn.user_id, str(turn.session_id), str(turn.request_id)
        )
        if (
            request is None
            or message is None
            or request.session_id != str(turn.session_id)
            or request.request_hash != turn.request_hash()
        ):
            return AgentRunResult("blocked", code="request_scope_mismatch")
        if request.status != "running":
            return AgentRunResult(
                "replay" if request.status == "completed" else "retry_required", request, message
            )
        try:
            activity = await self.map_reader.get_current_activity(turn.user_id, turn.activity_id)
            initial = create_initial_state(turn, message_id=message.id, activity=activity)
            recovery = await load_turn_checkpoint(
                self.graph,
                self.repository,
                request=initial.request,
                activity=activity,
                owner_token=owner_token,
            )
            state = recovery.state
            if recovery.status == "commit_check_required" and self._committer is not None:
                return await self._finish_checked_commit(turn, state, owner_token)
            if recovery.status not in ("ready", "finalize_required", "awaiting_input"):
                return AgentRunResult("blocked", request, message, code=recovery.status)
            if recovery.status == "awaiting_input":
                return AgentRunResult("awaiting_input", request, message, state)
            if recovery.status == "ready":
                resumed = await self.repository.requests.claim_resume(
                    turn.user_id, str(turn.request_id), owner_token=str(owner_token)
                )
                if resumed is None:
                    return AgentRunResult("blocked", code="ownership_lost")
                owner_token = UUID(resumed.owner_token)
            # 호출 직전 서버가 꺼졌다면 실제 실행 여부가 불명확하므로 재호출 시도도 기록한다.
            for node, field, as_node in (
                ("agent", "model_calls", "reserve_model"),
                ("tools", "tool_calls", "reserve_tool"),
            ):
                if node in recovery.next_nodes:
                    await self._guard(state, owner_token)
                    count = getattr(state, field)
                    await self.graph.aupdate_state(
                        checkpoint_config(state.request), {field: count + 1}, as_node=as_node
                    )
                    state = state.model_copy(update={field: count + 1})
            return await self._drive(
                state,
                owner_token,
                initial=False,
                finalize_only=recovery.status == "finalize_required",
                progress=progress,
            )
        except asyncio.CancelledError:
            raise
        except Exception as error:
            return await self._fail(turn, owner_token, error)

    async def settle_expired(
        self, user_id: str, request_id: str, *, continue_selection: bool = True
    ) -> AgentRunResult | None:
        """실행권이 만료된 진행 중 요청을 상태 조회 전에 정리한다.

        - 선택·질문 대기 중이고 기한이 남았으면 그대로 둔다(대기 중 실행권 만료는 정상).
        - 저장 요청을 보냈을 수 있으면 메인 서버에 저장 여부를 확인해 완료·실패로 닫는다.
        - 고른 뒤 멈췄으면 그 선택으로, 선택 시간이 지났으면 모든 경험으로 정리·저장까지 이어 실행한다.
          `continue_selection=False`면 이어 실행하지 않고 중단된 요청으로 닫는다.
        - 그 밖에는 중단된 요청으로 실패 처리한다. 정리할 것이 없으면 None.
        """
        row = await self.repository.requests.get_request(user_id, request_id)
        if (
            row is None
            or row.status != "running"
            or row.lease_expires_at is None
            or row.lease_expires_at > datetime.now(UTC)
        ):
            return None
        message = await self.repository.messages.get_message(user_id, row.session_id, request_id)
        turn = stored_turn(row, message) if message is not None else None
        if turn is None:
            return None
        state = None
        config = None
        try:
            activity = await self.map_reader.get_current_activity(user_id, turn.activity_id)
            request = create_initial_state(turn, message_id=message.id, activity=activity).request
            config = checkpoint_config(request)
            snapshot = await self.graph.aget_state(config)
            state = AgentState.model_validate(snapshot.values) if snapshot.values else None
        except (SessionNotFoundError, ValueError):
            activity = None
        if (
            state is not None
            and activity is not None
            and state.phase == "awaiting_input"
            and state.commit_request is None
            and not (row.input_meta or {}).get("selection_submission")
            and any(
                item.kind in ("question", "selection")
                for item in load_active_work(
                    state.request, activity, state.active_work, now=datetime.now(UTC)
                )
            )
        ):
            return None
        claimed = await self.repository.requests.claim_expired(user_id, request_id)
        if claimed is None:
            return None
        owner = UUID(claimed.owner_token)
        if state is not None and (
            state.commit_request is not None or state.commit_result is not None
        ):
            if self._committer is None:
                # 저장됐을 수 있으므로 실패로 닫지 않는다. 취소 표시가 있으면 완료 저장도
                # 거절되므로 그대로 두고, 저장 연결이 없으면 연결 뒤 다시 정리한다.
                return AgentRunResult("blocked", claimed, message, code="commit_check_required")
            if claimed.cancel_requested:
                try:
                    result = state.commit_result
                    if result is None and state.commit_request is not None:
                        result = await confirm_commit(self._committer, state.commit_request)
                    if result is None:
                        return AgentRunResult(
                            "blocked", claimed, message, code="commit_check_required"
                        )
                    finished = await self.repository.turns.complete_turn(
                        user_id,
                        str(turn.session_id),
                        request_id,
                        owner_token=str(owner),
                        ai_responses=["중단 요청 전에 변경 사항이 이미 맵에 반영되었습니다."],
                        commit_result=result,
                        allow_cancelled_commit=True,
                    )
                    if finished is not None:
                        return AgentRunResult("completed", finished.request, finished.message)
                except CommitUnknownError:
                    pass
                return AgentRunResult("blocked", claimed, message, code="commit_check_required")
            return await self.resume(turn, owner_token=owner)
        if claimed.cancel_requested:
            error = ExecutionStoppedError("cancelled", "요청이 중단되었습니다.")
        elif (
            continue_selection
            and state is not None
            and activity is not None
            and config is not None
            and state.phase == "awaiting_input"
            and waiting_selection(state) is not None
        ):
            marker = (claimed.input_meta or {}).get("selection_submission")
            if marker is not None:
                try:
                    selection = waiting_selection(state)
                    if (
                        not isinstance(marker, dict)
                        or marker.get("checkpoint_id")
                        != snapshot.config.get("configurable", {}).get("checkpoint_id")
                        or str(selection.selection_id) != marker.get("selection_id")
                        or state.request_hash != turn.request_hash()
                        or state.activity.activity_version != activity.activity_version
                        or marker.get("fingerprint")
                        != _selection_fingerprint(selection, state.sources)
                        or (claimed.input_meta or {})
                        .get("selection_offers", {})
                        .get(str(selection.selection_id))
                        != marker.get("fingerprint")
                    ):
                        raise ValueError("selection changed")
                    selection.validate_sources(state.sources)
                    submission = SelectionSubmission.model_validate(
                        {
                            "selection_id": marker["selection_id"],
                            "candidate_ids": marker["candidate_ids"],
                        }
                    )
                    if not set(submission.candidate_ids) <= {
                        candidate.candidate_id for candidate in selection.candidates
                    }:
                        raise ValueError("unknown candidate")
                except (AttributeError, KeyError, TypeError, ValueError):
                    error = ExecutionStoppedError(
                        "selection_unavailable",
                        "이전 선택을 확인하지 못했습니다. 다시 요청해 주세요.",
                    )
                else:
                    return await self._continue_selection(
                        turn, config, submission, owner, auto=False
                    )
            else:
                return await self._continue_selection(turn, config, None, owner, auto=True)
        elif continue_selection and state is not None and state.phase == "awaiting_input":
            error = ExecutionStoppedError(
                "input_expired", "답변 기한이 지났어요. 다시 요청해 주세요."
            )
        else:
            error = ExecutionStoppedError(
                "execution_interrupted", "처리가 중단됐어요. 다시 요청해 주세요."
            )
        return await self._fail(turn, owner, error)

    async def abandon_waiting(self, user_id: str, request_id: str) -> bool:
        """선택·질문을 기다리던 요청을 새 채팅이 왔을 때 닫는다. 닫았으면 True."""
        text = "새 요청을 보내 이전 경험 선택을 닫았어요."
        return await self._close_waiting(user_id, request_id, code="selection_abandoned", text=text)

    async def cancel_waiting(self, user_id: str, request_id: str) -> bool:
        """선택·질문을 기다리던 요청을 사용자가 중지하면 바로 닫는다. 닫았으면 True.

        대기 중에는 실행 중인 작업이 없어 취소 표시를 확인할 주체가 없다. 그대로 두면
        대기 시간이 끝날 때까지 요청이 진행 중으로 남아 활동 편집 제한이 풀리지 않는다.
        저장은 취소 표시가 있으면 `cancelled`로 기록된다.
        """
        return await self._close_waiting(
            user_id, request_id, code="cancelled", text="요청이 중단되었습니다."
        )

    async def fail_undelivered_selection(self, user_id: str, request_id: str) -> bool:
        """카카오에 선택 목록을 보내지 못한 요청을 저장 없이 닫는다. 닫았으면 True."""
        text = "카카오톡에 경험 선택 안내를 전달하지 못했어요. 다시 시도해 주세요."
        return await self._close_waiting(
            user_id, request_id, code="selection_undelivered", text=text
        )

    async def expired_selection(self, user_id: str, request_id: str) -> bool:
        """고르지 않은 채 시간이 지나 모든 경험으로 정리할 선택인지."""
        row = await self.repository.requests.get_request(user_id, request_id)
        if row is None or (row.input_meta or {}).get("selection_submission"):
            return False
        found = await self._waiting_state(row)
        selection = waiting_selection(found[1]) if found is not None else None
        return selection is not None and selection.expires_at <= datetime.now(UTC)

    async def _waiting_state(self, row: RequestRow) -> tuple[CurrentActivity, AgentState] | None:
        """사용자의 답을 기다리는 요청의 현재 활동과 저장된 상태. 기다리는 중이 아니면 None."""
        if row.status != "running":
            return None
        message = await self.repository.messages.get_message(
            row.user_id, row.session_id, row.request_id
        )
        turn = stored_turn(row, message) if message is not None else None
        if turn is None:
            return None
        try:
            activity = await self.map_reader.get_current_activity(row.user_id, turn.activity_id)
            request = create_initial_state(turn, message_id=message.id, activity=activity).request
            snapshot = await self.graph.aget_state(checkpoint_config(request))
            state = AgentState.model_validate(snapshot.values) if snapshot.values else None
        except (SessionNotFoundError, ValueError):
            return None
        if (
            state is None
            or state.phase != "awaiting_input"
            or state.commit_request is not None
            or state.commit_result is not None
        ):
            return None
        return activity, state

    async def _close_waiting(self, user_id: str, request_id: str, *, code: str, text: str) -> bool:
        """대기 중인 요청을 실패로 닫는다.

        대기 중에는 실행 중인 작업이 없으므로 행에 기록된 실행권으로 닫는다. 대기가 길어
        실행권이 만료됐으면 먼저 확보한다. 그사이 선택이 제출되거나 시간 만료로 정리가
        시작돼 실행권이 바뀌었으면 닫지 않는다(실행권 비교로 한쪽만 성공).
        """
        row = await self.repository.requests.get_request(user_id, request_id)
        if row is None or not row.owner_token:
            return False
        found = await self._waiting_state(row)
        if found is None:
            return False
        activity, state = found
        owner = row.owner_token
        if row.lease_expires_at is None or row.lease_expires_at <= datetime.now(UTC):
            claimed = await self.repository.requests.claim_expired(user_id, request_id)
            if claimed is None:
                return False
            owner = claimed.owner_token
        elif not load_active_work(
            state.request, activity, state.active_work, now=datetime.now(UTC)
        ):
            # 실행권이 살아 있는데 대기 기한이 지났으면 시간 만료 정리가 실행 중이다.
            return False
        finished = await self.repository.turns.fail_turn(
            user_id,
            row.session_id,
            request_id,
            owner_token=owner,
            ai_responses=[text],
            error={"code": code, "message": text},
        )
        return finished is not None

    async def selection_event(
        self,
        user_id: str,
        request_id: str,
        *,
        verify_sources: Callable[[tuple[SourceEvidence, ...]], Awaitable[bool]],
    ) -> SelectionRequiredEvent | None:
        """선택을 기다리는 요청이면 화면용 선택을 읽고 제시 기록을 남긴다. 아니면 None."""
        row = await self.repository.requests.get_request(user_id, request_id)
        if row is None or row.status != "running":
            return None
        message = await self.repository.messages.get_message(user_id, row.session_id, request_id)
        turn = stored_turn(row, message) if message is not None else None
        if turn is None:
            return None
        try:
            activity = await self.map_reader.get_current_activity(user_id, turn.activity_id)
        except SessionNotFoundError:
            return None
        request = create_initial_state(turn, message_id=message.id, activity=activity).request
        return await load_waiting_selection(
            self.graph,
            self.repository,
            request=request,
            activity=activity,
            verify_sources=verify_sources,
        )

    async def submit_selection(
        self,
        turn: TurnInput,
        submission: SelectionSubmission,
        *,
        verify_sources: Callable[[tuple[SourceEvidence, ...]], Awaitable[bool]],
        progress: Progress | None = None,
    ) -> AgentRunResult:
        """사용자가 고른 경험으로 대기 중인 요청을 이어 실행한다.

        서버가 인증·현재 원문 접근 확인(verify_sources)을 제공해야 한다. 선택을 확보한 뒤
        경험별 원문 묶음을 만들고, 선택 원문으로 정리 → 안내 답변 → 저장까지 진행한다.
        """
        row = await self.repository.requests.get_request(turn.user_id, str(turn.request_id))
        message = await self.repository.messages.get_message(
            turn.user_id, str(turn.session_id), str(turn.request_id)
        )
        if (
            row is None
            or message is None
            or row.session_id != str(turn.session_id)
            or row.request_hash != turn.request_hash()
        ):
            return AgentRunResult("blocked", code="request_scope_mismatch")
        if row.status != "running" or row.cancel_requested:
            return AgentRunResult("blocked", row, message, code="selection_unavailable")
        try:
            activity = await self.map_reader.get_current_activity(turn.user_id, turn.activity_id)
        except SessionNotFoundError:
            return AgentRunResult("blocked", row, message, code="activity_deleted")
        request = create_initial_state(turn, message_id=message.id, activity=activity).request
        config = checkpoint_config(request)
        try:
            state = AgentState.model_validate((await self.graph.aget_state(config)).values)
            waiting = waiting_selection(state)
        except ValueError:
            waiting = None
        if (
            waiting is not None
            and waiting.selection_id == submission.selection_id
            and (waiting.request_id == request.request_id)
        ):
            # 고르지 않은 경험과 같은 문장을 쓰면 경험을 나눌 수 없어 거절한다. 함께 고르게 안내한다.
            overlap = overlapping_candidates(waiting, submission, state.sources)
            if overlap:
                return AgentRunResult(
                    "blocked", code="selection_overlap", detail={"candidate_ids": list(overlap)}
                )
        claimed = await claim_waiting_selection(
            self.graph,
            self.repository,
            request=request,
            activity=activity,
            submission=submission,
            verify_sources=verify_sources,
        )
        if claimed is None:
            return AgentRunResult("blocked", code="selection_unavailable")
        owner = UUID(claimed.request.owner_token)
        return await self._continue_selection(
            turn, config, submission, owner, auto=False, progress=progress
        )

    @timed_turn
    async def _continue_selection(
        self,
        turn: TurnInput,
        config: RunnableConfig,
        submission: SelectionSubmission | None,
        owner: UUID,
        *,
        auto: bool,
        progress: Progress | None = None,
    ) -> AgentRunResult:
        """확보한 선택으로 원문을 묶고, 선택 결과를 남긴 뒤 정리·저장까지 이어 실행한다.

        submission이 None이면(선택 시간 만료) 모든 후보를 고른 것으로 본다.
        """
        try:
            state = AgentState.model_validate((await self.graph.aget_state(config)).values)
            selection = waiting_selection(state)
            if selection is None or (
                submission is not None and selection.selection_id != submission.selection_id
            ):
                raise ExecutionStoppedError(
                    "invalid_wait_state", "선택 대기를 확인하지 못했습니다."
                )
            if submission is None:
                submission = SelectionSubmission(
                    selection_id=selection.selection_id,
                    candidate_ids=tuple(c.candidate_id for c in selection.candidates),
                )
            prepared = await build_selected_sources(
                request=state.request,
                selection=selection,
                submission=submission,
                sources=state.sources,
                fetcher=self._expander,
            )
            await self._guard(state, owner)
            recorded = await self.repository.requests.record_selection_result(
                turn.user_id,
                str(turn.request_id),
                owner_token=str(owner),
                result=selection_result(selection, submission, auto=auto).model_dump(mode="json"),
            )
            if not recorded:
                raise ExecutionStoppedError(
                    "ownership_lost", "실행권이 만료되었거나 변경되어 중단했습니다."
                )
            values = selection_resume_values(state, selection, prepared)
            await self.graph.aupdate_state(config, values, as_node="agent")
            state = AgentState.model_validate({**state.checkpoint_values(), **values})
            return await self._drive(state, owner, initial=False, progress=progress)
        except asyncio.CancelledError:
            raise
        except Exception as error:
            return await self._fail(turn, owner, error)

    async def _guard(self, state: AgentState, owner: UUID) -> None:
        """실행권·현재 활동 존재·해당 활동 버전을 확인하고 다른 활동의 변경은 허용한다.

        DB를 한 번 다녀오므로 AI·도구 호출의 앞뒤와 저장 직전에만 부른다.
        """
        request = state.request
        with measure("check"):
            check = await self.map_reader.check_execution(
                self.repository.requests,
                user_id=request.user_id,
                session_id=str(request.session_id),
                request_id=str(request.request_id),
                owner_token=owner,
                activity_id=request.activity_id,
            )
        if check.session_activity_id != request.activity_id:
            raise _activity_deleted()
        if not check.renewed:
            raise ExecutionStoppedError(
                "ownership_lost", "실행권이 만료되었거나 변경되어 중단했습니다."
            )
        if check.cancelled:
            raise ExecutionStoppedError("cancelled", "요청이 중단되었습니다.")
        if check.activity_version is None:
            raise SessionNotFoundError()
        if check.activity_version != state.activity.activity_version:
            raise ExecutionStoppedError(
                "activity_version_conflict",
                "작업 중 활동 내용이 변경되었습니다. 최신 내용으로 다시 요청해 주세요.",
            )

    async def _activity_files(self, state: AgentState) -> dict[str, JsonValue] | None:
        """파일 조회를 쓸 수 있을 때만 서버가 확인한 활동 첨부 목록을 만든다."""
        if self._file_catalog is None or "file_lookup" not in self.tools.enabled_names:
            return None
        request = state.request
        try:
            page = await self._file_catalog.search_activity_files(
                user_id=int(request.user_id),
                activity_id=int(request.activity_id),
                query=None,
                limit=ACTIVITY_FILE_LIMIT,
                offset=0,
            )
        except Exception:
            # 목록 조회가 실패해도 요청은 진행한다. 모델은 file_lookup search로 다시 확인할 수 있다.
            logger.warning("활동 첨부 목록을 조회하지 못했습니다.")
            return {"status": "unavailable", "files": []}
        current = {a.attachment_id for a in request.attachments if a.attachment_id}
        return {
            "status": "ok",
            "files": [
                {
                    "file_id": str(f.attachment_id),
                    "filename": f.filename,
                    "content_type": f.content_type,
                    "attached_at": f.attached_at.isoformat(),
                    "attached_this_turn": f.attachment_id in current,
                    "readable": f.readable,
                }
                for f in page.files
            ],
            "more_files": page.next_offset is not None,
        }

    async def _drive(
        self,
        state: AgentState,
        owner: UUID,
        *,
        initial: bool,
        finalize_only: bool = False,
        progress: Progress | None = None,
    ) -> AgentRunResult:
        base = None
        if not finalize_only:
            # 실행 확인은 graph가 AI·도구를 부르기 직전에 한다.
            with measure("recent_turns"):
                try:
                    recent = await load_recent_turns(self.repository, state.request)
                except SessionLinkError:
                    raise _activity_deleted() from None
            # Context 구성·모델 생성에 실패해도 원문은 이미 저장돼 있다.
            raw_model = (
                self._model
                if self._model is not None
                else get_experience_map_llm(model=self.settings.model)
            )
            with measure("activity_files"):
                activity_files = await self._activity_files(state)
            schemas = self.tools.sdk_schemas()
            model = (
                raw_model.bind_tools(schemas, max_tokens=self.settings.output_tokens)
                if schemas
                else raw_model.bind(max_tokens=self.settings.output_tokens)
            )
            base = build_agent_context(
                request=state.request,
                activity=state.activity,
                recent_turns=recent,
                active_work=state.active_work,
                budget=build_context_budget(self.settings, self.tools),
                count_tokens=self._count_tokens,
                available_tools=self.tools.enabled_names,
                activity_files=activity_files,
            )
            execution = AgentExecutionContext(
                model=model,
                tools=self.tools,
                base_context=base,
                settings=self.settings,
                count_tokens=self._count_tokens,
                guard=lambda: self._guard(state, owner),
                committer=self._committer,
                progress=progress,
                intent=self._intent,
                recent_turns=tuple(recent),
            )
            config = checkpoint_config(state.request)
            request_row = await self.repository.requests.get_request(
                state.request.user_id, str(state.request.request_id)
            )
            if request_row is None or request_row.lease_expires_at is None:
                raise ExecutionStoppedError("ownership_lost", "실행권을 확인하지 못했습니다.")
            lease_remaining = (request_row.lease_expires_at - datetime.now(UTC)).total_seconds()
            renew_interval = max(0.05, min(30, lease_remaining / 3))
            async with LeaseRenewer(
                self.repository.requests,
                state.request.user_id,
                str(state.request.request_id),
                owner_token=str(owner),
                interval_seconds=renew_interval,
            ) as renewer:
                task = asyncio.create_task(
                    self._run_graph(state, config, execution, initial=initial)
                )
                cancelled = asyncio.create_task(renewer.cancelled.wait())
                lost = asyncio.create_task(renewer.lost.wait())
                try:
                    done, _ = await asyncio.wait(
                        (task, cancelled, lost), return_when=asyncio.FIRST_COMPLETED
                    )
                    if cancelled in done or lost in done:
                        await self._stop_unless_commit_sent(config)
                    if cancelled in done:
                        raise ExecutionStoppedError("cancelled", "요청이 중단되었습니다.")
                    if lost in done:
                        raise ExecutionStoppedError(
                            "ownership_lost", "실행권을 확인하지 못해 중단했습니다."
                        )
                    state = AgentState.model_validate(task.result())
                finally:
                    for job in (task, cancelled, lost):
                        if not job.done():
                            job.cancel()
                    await asyncio.gather(task, cancelled, lost, return_exceptions=True)
        if state.phase == "committed":
            # 저장 뒤에는 활동 버전이 올라가므로 버전 검사 없이 실제 저장 결과로 완료한다.
            return await self._complete(state, owner, base)
        await self._guard(state, owner)
        if state.phase == "awaiting_input":
            request = await self.repository.requests.get_request(
                state.request.user_id, str(state.request.request_id)
            )
            message = await self.repository.messages.get_message(
                state.request.user_id, str(state.request.session_id), str(state.request.request_id)
            )
            active_work = tuple(
                load_active_work(
                    state.request, state.activity, state.active_work, now=datetime.now(UTC)
                )
            )
            if not any(item.kind in ("question", "selection") for item in active_work):
                raise ExecutionStoppedError(
                    "invalid_wait_state", "유효한 질문이나 선택 항목이 없어 처리를 중단했습니다."
                )
            state = state.model_copy(update={"active_work": active_work})
            return AgentRunResult("awaiting_input", request, message, state, context=base)
        if (
            state.phase != "finished"
            or state.draft.items
            or state.commit_request is not None
            or state.commit_result is not None
        ):
            raise ExecutionStoppedError("incomplete_response", "처리 결과를 확인하지 못했습니다.")
        return await self._complete(state, owner, base)

    async def _stop_unless_commit_sent(self, config: RunnableConfig) -> None:
        """저장 요청을 이미 보냈을 수 있으면 실패로 닫지 않고 저장 여부 확인으로 넘긴다."""
        snapshot = await self.graph.aget_state(config)
        if snapshot.values.get("commit_request") is not None:
            raise CommitUnknownError(
                "commit_check_required",
                "저장 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.",
            )

    async def _finish_checked_commit(
        self, turn: TurnInput, state: AgentState, owner: UUID
    ) -> AgentRunResult:
        """보낸 저장 요청의 실제 결과를 확인해 완료한다. 저장 요청은 다시 보내지 않는다."""
        resumed = await self.repository.requests.claim_resume(
            state.request.user_id, str(state.request.request_id), owner_token=str(owner)
        )
        if resumed is None:
            return AgentRunResult("blocked", code="ownership_lost")
        owner = UUID(resumed.owner_token)
        try:
            result = state.commit_result
            if result is None:
                if self._committer is None or state.commit_request is None:
                    raise ExecutionStoppedError("invalid_state", "저장 요청을 확인하지 못했습니다.")
                result = await confirm_commit(self._committer, state.commit_request)
            checked = AgentState.model_validate(
                {
                    **state.checkpoint_values(),
                    "commit_result": result.model_dump(mode="json"),
                    "phase": "committed",
                }
            )
            return await self._complete(checked, owner, None)
        except asyncio.CancelledError:
            raise
        except Exception as error:
            return await self._fail(turn, owner, error)

    async def _complete(
        self, state: AgentState, owner: UUID, base: AgentContext | None
    ) -> AgentRunResult:
        state = with_experience_explanation(state)
        with measure("complete"):
            finished = await self.repository.turns.complete_turn(
                state.request.user_id,
                str(state.request.session_id),
                str(state.request.request_id),
                owner_token=str(owner),
                ai_responses=list(state.final_responses),
                commit_result=state.commit_result,
            )
        if finished is None:
            current = await self.repository.requests.get_request(
                state.request.user_id, str(state.request.request_id)
            )
            if (
                current is not None
                and current.status == "running"
                and current.owner_token == str(owner)
                and current.cancel_requested
            ):
                raise ExecutionStoppedError("cancelled", "요청이 중단되었습니다.")
            return AgentRunResult("blocked", code="finalization_rejected")
        return AgentRunResult("completed", finished.request, finished.message, state, context=base)

    async def _run_graph(
        self,
        state: AgentState,
        config: RunnableConfig,
        execution: AgentExecutionContext,
        *,
        initial: bool,
    ) -> dict[str, JsonValue]:
        """호출·도구 경계마다 checkpoint를 이어 실행해 누적 횟수로 중단하지 않는다."""
        values = state.checkpoint_values() if initial else None
        while True:
            result = await self.graph.ainvoke(
                values,
                config,
                context=execution,
                durability="sync",
                interrupt_after=["agent", "tools"],
            )
            state = AgentState.model_validate(result)
            if state.phase in ("finished", "awaiting_input", "committed"):
                return state.checkpoint_values()
            snapshot = await self.graph.aget_state(config)
            if not snapshot.next:
                raise ExecutionStoppedError(
                    "incomplete_response", "처리 결과를 확인하지 못했습니다."
                )
            values = None

    async def _fail(self, turn: TurnInput, owner: UUID, error: Exception) -> AgentRunResult:
        if isinstance(error, CommitUnknownError):
            # 이미 저장됐을 수 있으므로 실패로 닫지 않는다. 복구 시 저장 여부부터 확인한다.
            # 이 실행의 세대를 전달해 파일 실패를 기록하되 다른 실행권의 행은 사용하지 않는다.
            row = await self.repository.requests.get_request(turn.user_id, str(turn.request_id))
            if row is not None and row.owner_token == str(owner) and row.status == "running":
                return AgentRunResult("blocked", request=row, code=error.code)
            return AgentRunResult("blocked", code=error.code)
        if isinstance(error, ExecutionStoppedError):
            code, message = error.code, error.message
        elif isinstance(error, ContextBudgetExceededError):
            code, message = (
                "context_budget_exceeded",
                "한 번에 확인할 내용이 너무 많습니다. 요청 범위를 나눠주세요.",
            )
        elif isinstance(error, TimeoutError):
            code, message = (
                "execution_timeout",
                "외부 호출의 응답을 받지 못했습니다. 다시 요청해 주세요.",
            )
        else:
            code, message = (
                "agent_execution_failed",
                "요청을 처리하지 못했습니다. 다시 요청해 주세요.",
            )
        finished = await self.repository.turns.fail_turn(
            turn.user_id,
            str(turn.session_id),
            str(turn.request_id),
            owner_token=str(owner),
            ai_responses=[message],
            error={"code": code, "message": message},
        )
        if finished is None:
            return AgentRunResult("blocked", code=code)
        # 진행 내용은 checkpoint가 기준이며 접수 당시 상태를 최신으로 반환하지 않는다.
        stored_code = (finished.request.error or {}).get("code")
        return AgentRunResult(
            "failed",
            finished.request,
            finished.message,
            code=stored_code if isinstance(stored_code, str) else code,
        )
