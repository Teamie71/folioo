"""프로그램 설명: 웹 API가 부르는 경험정리 기능(세션·대화 조회, 채팅, 경험 선택, 재시도, 취소)

실제 실행은 AgentRuntime이 하고, 여기서는 진행 상황과 결과를 화면 이벤트로 넘긴다.

- 상태 조회는 실행 시간이 지난 요청을 먼저 정리한다. 저장 여부를 확인하고, 선택 시간이 지났으면
  모든 경험으로 이어서 정리하거나 실패로 끝낸다. 오래 걸리면 running으로 답하고 뒤에서 계속한다.
- 선택을 기다리는 요청은 정리하지 않고, 화면에 다시 보여 줄 선택을 함께 돌려준다.
- 새 채팅이 오면 이전 선택 대기를 먼저 닫는다. 시간이 지난 선택은 닫지 않고 모든 경험으로 정리한다.
- 재시도는 실패 후 24시간 안, 세션의 마지막 요청에만 허용한다.
- 첨부는 요청 본문이 아니라 티켓의 첨부 ID만 인정하고, 파일명·형식은 메인 서버에서 확인한다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 카카오 채널 구분과 진행 중 선택 조회 추가 [FO-258] |
| 2026.12.30 | 최진혁 | 새 채팅이 와도 시간이 지난 선택은 닫지 않고 정리 [FO-281] |
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

import httpx
from pydantic import BaseModel, ValidationError

from app.schemas.experience_map import (
    MessageItem,
    MessagesResponse,
    ProcessingCompleteEvent,
    RequestErrorInfo,
    RequestStateResponse,
    SessionStateResponse,
    SuggestionInfo,
)
from common.http_client import MainServerError
from features.experience_agent.agent.runtime import AgentRunResult, AgentRuntime
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.api.events import finished_events, started_event, step_event
from features.experience_agent.errors import (
    AttachmentResolveFailedError,
    AttachmentTooLargeError,
    AttachmentUnavailableError,
    IdempotencyKeyReusedError,
    InvalidRequestError,
    RequestNotFoundError,
    RetryExpiredError,
    RetryNotAllowedError,
    SessionNotFoundError,
)
from features.experience_agent.integrations.files.attachments import (
    ATTACHMENT_MAX_BYTES,
    AttachmentResolveClient,
    ResolvedAttachment,
)
from features.experience_agent.integrations.files.failures import collect_file_failures
from features.experience_agent.storage import ExperienceRepository, get_repository
from features.experience_agent.storage.models import RequestRow
from features.experience_agent.storage.turns import TurnAttachment, TurnInput, stored_turn
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
    SelectionResult,
)

logger = logging.getLogger(__name__)

# 화면 이벤트 하나를 받는 함수. HTTP 계층이 SSE로 내보낸다.
Emit = Callable[[BaseModel], Awaitable[None]]

# 상태 조회가 만료 정리를 기다리는 최대 시간. 넘으면 running으로 답하고 정리는 계속한다.
SETTLE_WAIT_SECONDS = 3.0


def _selection_result(input_meta: dict | None) -> SelectionResult | None:
    """요청 행에 남긴 선택 결과. 없거나 형식이 다르면 None."""
    value = (input_meta or {}).get("selection_result")
    if value is None:
        return None
    try:
        return SelectionResult.model_validate(value)
    except ValueError:
        logger.warning("저장된 선택 결과 형식을 읽지 못했습니다.")
        return None


async def _checkpoint_sources_available(sources: tuple[SourceEvidence, ...]) -> bool:
    """선택 원문은 서버가 이 요청 범위에서 모은 checkpoint 값이므로 다시 확인하지 않는다.

    첨부 삭제 뒤 선택 제출을 막아야 하면 여기서 메인 서버 첨부 상태를 확인한다.
    """
    return True


def _default_runtime() -> AgentRuntime:
    from common.checkpointer.factory import get_checkpointer
    from common.db.connection import get_pool
    from features.experience_agent.assembly import build_agent_runtime
    from features.experience_agent.integrations.backend import ExperienceMapMainClient

    return build_agent_runtime(get_pool(), get_checkpointer(), committer=ExperienceMapMainClient())


class ExperienceMapService:
    """저장된 기록 조회와 사용자 취소 표시만 담당한다."""

    def __init__(
        self,
        repository: ExperienceRepository | None = None,
        runtime: AgentRuntime | None = None,
        settle_wait_seconds: float = SETTLE_WAIT_SECONDS,
        attachment_resolver: AttachmentResolveClient | None = None,
    ) -> None:
        self._repository = repository
        self._runtime = runtime
        self._resolver = attachment_resolver
        self._settle_wait = settle_wait_seconds
        self._background: set[asyncio.Task] = set()

    @property
    def runtime(self) -> AgentRuntime:
        """실제 DB·checkpoint·메인 서버 저장으로 조립한 실행기. 처음 쓸 때 만든다."""
        if self._runtime is None:
            self._runtime = _default_runtime()
        return self._runtime

    @property
    def repository(self) -> ExperienceRepository:
        return self._repository or get_repository()

    async def require_session(self, user_id: str, session_id: str) -> None:
        """현재 사용자의 세션인지 확인한다."""
        if await self.repository.sessions.get_session(user_id, session_id) is None:
            raise SessionNotFoundError()

    async def prepare_chat(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        user_message: str | None,
        view: str | None,
        attachment_ids: tuple[str, ...],
        channel: Literal["WEB", "KAKAO"] = "WEB",
    ) -> TurnInput:
        """스트림을 열기 전에 채팅 입력을 확정한다. 여기서 나는 오류는 JSON으로 답한다.

        활동은 세션에 묶인 값을 쓰고, 첨부는 티켓의 ID 순서대로 메인 서버에서 확인한다.
        같은 요청 ID로 다른 입력을 보내면 실행 전에 거절한다.
        """
        session = await self.repository.sessions.get_session(user_id, session_id)
        if session is None:
            raise SessionNotFoundError()
        existing = await self.repository.requests.get_request(user_id, request_id)
        if existing is not None and existing.status == "completed":
            if existing.session_id != session_id:
                raise IdempotencyKeyReusedError()
            message = await self.repository.messages.get_message(user_id, session_id, request_id)
            saved = stored_turn(existing, message) if message is not None else None
            if (
                saved is None
                or saved.user_message != user_message
                or saved.view != view
                or tuple(str(item.attachment_id) for item in saved.attachments) != attachment_ids
            ):
                raise IdempotencyKeyReusedError()
            return saved
        attachments = await self._resolve_attachments(user_id, request_id, attachment_ids)
        try:
            turn = TurnInput(
                user_id=user_id,
                session_id=session_id,
                activity_id=session.block_id,
                request_id=request_id,
                user_message=user_message,
                attachments=attachments,
                channel=channel,
                view=view,
            )
        except ValidationError as exc:
            raise InvalidRequestError("메시지와 파일 중 하나 이상이 필요합니다.") from exc
        if existing is not None and (
            existing.session_id != session_id or existing.request_hash != turn.request_hash()
        ):
            raise IdempotencyKeyReusedError()
        return turn

    async def _resolve_attachments(
        self, user_id: str, request_id: str, attachment_ids: tuple[str, ...]
    ) -> tuple[TurnAttachment, ...]:
        if not attachment_ids:
            return ()
        resolver = self._resolver or AttachmentResolveClient()
        try:
            result = await resolver.resolve(user_id=user_id, request_id=request_id)
        except MainServerError as exc:
            # 메인 서버가 복구 지침을 주면 따른다(retry: 잠시 뒤 재시도, stop: 다시 첨부).
            recovery = getattr(exc, "recovery", None)
            if recovery == "stop" or (recovery is None and 400 <= exc.status_code < 500):
                raise AttachmentUnavailableError() from exc
            raise AttachmentResolveFailedError() from exc
        except httpx.HTTPError as exc:
            raise AttachmentResolveFailedError() from exc
        files = {str(item.attachment_id): item for item in result.files}
        if set(files) != set(attachment_ids):
            raise AttachmentUnavailableError()
        attachments = []
        for attachment_id in attachment_ids:
            item = files[attachment_id]
            if not isinstance(item, ResolvedAttachment):
                # 파일별 실패. 저장소 일시 오류(retry)는 재시도, 삭제·만료(stop)는 다시 첨부.
                if item.recovery == "retry":
                    raise AttachmentResolveFailedError()
                raise AttachmentUnavailableError()
            if item.size_bytes > ATTACHMENT_MAX_BYTES:
                raise AttachmentTooLargeError()
            try:
                attachments.append(
                    TurnAttachment(
                        attachment_id=item.attachment_id,
                        filename=item.filename,
                        content_type=item.content_type,
                    )
                )
            except ValidationError as exc:
                raise AttachmentUnavailableError() from exc
        return tuple(attachments)

    async def require_request(self, user_id: str, session_id: str, request_id: str) -> None:
        """이 세션의 요청인지 스트림을 열기 전에 확인한다."""
        await self._request_in_session(user_id, session_id, request_id)

    async def require_retry(self, user_id: str, session_id: str, request_id: str) -> None:
        """스트림을 열기 전에 재시도할 수 있는 요청인지 확인한다.

        Raises:
            RequestNotFoundError: 이 세션의 요청이 아님
            RetryNotAllowedError: 마지막 요청이 아니거나, 실패가 아니거나, 재시도할 수 없는 실패
            RetryExpiredError: 재시도 기간(24시간)이 지남
        """
        row = await self._request_in_session(user_id, session_id, request_id)
        latest = await self.repository.requests.get_latest_request(user_id, session_id)
        if latest is None or latest.request_id != row.request_id:
            raise RetryNotAllowedError()
        if row.status != "failed" or not row.retryable:
            raise RetryNotAllowedError()
        if not _can_retry(row):
            raise RetryExpiredError()

    async def run_retry(
        self, user_id: str, session_id: str, request_id: str, emit: Emit
    ) -> AgentRunResult:
        """실패한 요청을 다시 실행하며 채팅과 같은 이벤트를 보낸다."""
        row = await self._request_in_session(user_id, session_id, request_id)
        message = await self.repository.messages.get_message(user_id, session_id, request_id)
        turn = stored_turn(row, message) if message is not None else None
        await emit(started_event(request_id))
        if turn is None:
            result = AgentRunResult("blocked", row, message, code="request_scope_mismatch")
        else:
            with collect_file_failures() as failed:
                result = await self.runtime.retry(turn, progress=self._progress(emit))
            await self._record_failed_files(
                user_id, request_id, failed, turn.attachments, result.request
            )
        await self._emit_finished(user_id, request_id, session_id, result, emit)
        return result

    async def create_session(self, user_id: str, block_id: str) -> tuple[str, str]:
        session = await self.repository.sessions.get_or_create_session(user_id, block_id)
        latest = await self.repository.requests.get_latest_request(user_id, session.session_id)
        status = latest.status if latest and latest.status in {"running", "failed"} else "ready"
        return session.session_id, status

    async def get_session_state(self, user_id: str, session_id: str) -> SessionStateResponse:
        """마지막 요청 상태. 실행권이 만료된 요청은 먼저 정리하고, 재실행은 하지 않는다."""
        await self.require_session(user_id, session_id)
        latest = await self.repository.requests.get_latest_request(user_id, session_id)
        if latest is None:
            return SessionStateResponse(session_id=session_id, status="ready")
        latest, selection = await self._settled(user_id, latest)
        return SessionStateResponse(
            session_id=session_id,
            status=latest.status if latest.status != "completed" else "ready",
            active_request_id=latest.request_id,
            retryable=_can_retry(latest),
            failed_node=latest.failed_node,
            selection=selection,
        )

    async def _settled(
        self, user_id: str, row: RequestRow
    ) -> tuple[RequestRow, SelectionRequiredEvent | None]:
        """진행 중 요청이면 만료 정리 후 최신 행과 대기 중 선택을 돌려준다.

        정리·선택 조회가 실패해도 상태 조회 자체는 실패시키지 않는다.
        """
        if row.status != "running":
            return row, None
        try:
            await self._settle_briefly(user_id, row.request_id)
            row = await self.repository.requests.get_request(user_id, row.request_id) or row
            if row.status != "running":
                return row, None
            selection = await self.runtime.selection_event(
                user_id, row.request_id, verify_sources=_checkpoint_sources_available
            )
        except Exception:
            logger.exception("진행 중 요청을 정리하거나 선택을 읽지 못했습니다.")
            return row, None
        return row, selection

    async def _settle_briefly(self, user_id: str, request_id: str) -> None:
        """만료 정리를 시작해 잠시 기다린다. 시간 만료 정리처럼 길면 백그라운드로 계속한다.

        조회 요청이 끊겨도 정리는 멈추지 않는다. 실패는 로그로만 남긴다.
        """
        task = self._start_settling(user_id, request_id)
        await asyncio.wait({task}, timeout=self._settle_wait)

    def _start_settling(self, user_id: str, request_id: str) -> asyncio.Task:
        task = asyncio.create_task(self.settle_request(user_id, request_id))
        self._background.add(task)
        task.add_done_callback(self._settle_done)
        return task

    async def settle_request(self, user_id: str, request_id: str) -> AgentRunResult | None:
        """만료 정리(자동 선택 후 정리 포함)에서 읽지 못한 첨부도 기록한다."""
        with collect_file_failures() as failed:
            result = await self.runtime.settle_expired(user_id, request_id)
        if failed:
            row = await self.repository.requests.get_request(user_id, request_id)
            message = (
                await self.repository.messages.get_message(user_id, row.session_id, request_id)
                if row is not None
                else None
            )
            if message is not None:
                await self._record_failed_files(
                    user_id,
                    request_id,
                    failed,
                    message.attachments,
                    result.request if result else None,
                )
        return result

    def _settle_done(self, task: asyncio.Task) -> None:
        self._background.discard(task)
        if not task.cancelled() and task.exception() is not None:
            logger.error("만료 요청을 정리하지 못했습니다.", exc_info=task.exception())

    async def _request_in_session(
        self, user_id: str, session_id: str, request_id: str
    ) -> RequestRow:
        await self.require_session(user_id, session_id)
        row = await self.repository.requests.get_request(user_id, request_id)
        if row is None or row.session_id != session_id:
            raise RequestNotFoundError()
        return row

    async def get_request_state(
        self, user_id: str, session_id: str, request_id: str
    ) -> RequestStateResponse:
        row = await self._request_in_session(user_id, session_id, request_id)
        row, selection = await self._settled(user_id, row)
        latest = await self.repository.requests.get_latest_request(user_id, session_id)
        result = _to_request_state(row)
        if result.error is not None and (latest is None or latest.request_id != row.request_id):
            result = result.model_copy(
                update={"error": result.error.model_copy(update={"retryable": False})}
            )
        return result.model_copy(
            update={"selection": selection, "selection_result": _selection_result(row.input_meta)}
        )

    async def run_chat(self, turn: TurnInput, emit: Emit) -> AgentRunResult:
        """새 채팅 요청을 실행하며 시작·단계·결과 이벤트를 순서대로 보낸다."""
        await self.require_session(turn.user_id, str(turn.session_id))
        request_id = str(turn.request_id)
        await self._close_previous(turn.user_id, str(turn.session_id), request_id)
        await emit(started_event(request_id))
        with collect_file_failures() as failed:
            result = await self.runtime.run(turn, progress=self._progress(emit))
        await self._record_failed_files(
            turn.user_id, request_id, failed, turn.attachments, result.request
        )
        await self._emit_finished(turn.user_id, request_id, str(turn.session_id), result, emit)
        return result

    async def _record_failed_files(
        self,
        user_id: str,
        request_id: str,
        failed: set[UUID],
        attachments: tuple[TurnAttachment, ...] | list[dict[str, Any]],
        run_request: RequestRow | None,
    ) -> None:
        """이 요청에 첨부된 파일 중 읽지 못한 것만 남긴다(이전 요청 파일 실패는 제외)."""
        ids = []
        for item in attachments:
            raw = (
                item.attachment_id
                if isinstance(item, TurnAttachment)
                else item.get("attachment_id")
            )
            if raw is not None and UUID(str(raw)) in failed:
                ids.append(str(raw))
        if not ids or run_request is None:
            return
        try:
            await self.repository.requests.record_failed_attachments(
                user_id,
                request_id,
                ids,
                retry_count=(run_request.input_meta or {}).get("retry_count", 0),
            )
        except Exception:
            logger.exception("읽지 못한 첨부를 기록하지 못했습니다.")

    async def _close_previous(self, user_id: str, session_id: str, request_id: str) -> None:
        """세션에는 진행 중 요청이 하나뿐이라, 새 채팅 전에 멈춘 요청과 선택 대기를 닫는다.

        선택 대기는 새 요청으로 닫는다(사용자가 다른 요청으로 넘어감). 시간이 지난 선택은
        닫지 않고 모든 경험으로 정리하며, 새 채팅은 진행 중 안내를 받는다.
        그 밖의 멈춘 요청은 만료 정리 규칙을 따른다.
        실패해도 새 채팅은 그대로 시도한다(막히면 request_in_progress로 안내).
        """
        latest = await self.repository.requests.get_latest_request(user_id, session_id)
        if latest is None or latest.status != "running" or latest.request_id == request_id:
            return
        try:
            if await self.runtime.expired_selection(user_id, latest.request_id):
                self._start_settling(user_id, latest.request_id)
            elif not await self.runtime.abandon_waiting(user_id, latest.request_id):
                await self.runtime.settle_expired(user_id, latest.request_id)
        except Exception:
            logger.exception("이전 요청을 정리하지 못했습니다.")

    async def running_request(
        self, user_id: str, session_id: str
    ) -> tuple[RequestRow, SelectionRequiredEvent | None] | None:
        """세션에서 진행 중인 요청과, 선택을 기다리면 그 선택. 진행 중인 것이 없으면 None."""
        latest = await self.repository.requests.get_latest_request(user_id, session_id)
        if latest is None or latest.status != "running":
            return None
        return latest, await self.waiting_selection(user_id, latest.request_id)

    async def waiting_selection(
        self, user_id: str, request_id: str
    ) -> SelectionRequiredEvent | None:
        """요청이 선택을 기다리면 화면에 보여 줄 선택을 돌려준다."""
        return await self.runtime.selection_event(
            user_id, request_id, verify_sources=_checkpoint_sources_available
        )

    async def submit_selection(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        submission: SelectionSubmission,
        emit: Emit,
    ) -> AgentRunResult:
        """선택을 기다리는 요청에 고른 경험을 넘겨 정리·저장까지 이어 실행한다."""
        row = await self._request_in_session(user_id, session_id, request_id)
        message = await self.repository.messages.get_message(user_id, session_id, request_id)
        turn = stored_turn(row, message) if message is not None else None
        await emit(started_event(request_id))
        if turn is None:
            result = AgentRunResult("blocked", row, message, code="request_scope_mismatch")
        else:
            with collect_file_failures() as failed:
                result = await self.runtime.submit_selection(
                    turn,
                    submission,
                    verify_sources=_checkpoint_sources_available,
                    progress=self._progress(emit),
                )
            await self._record_failed_files(
                user_id, request_id, failed, turn.attachments, result.request
            )
        await self._emit_finished(user_id, request_id, session_id, result, emit)
        return result

    @staticmethod
    def _progress(emit: Emit):
        async def progress(name, status) -> None:
            await emit(step_event(name, status))

        return progress

    async def _emit_finished(
        self, user_id: str, request_id: str, session_id: str, result: AgentRunResult, emit: Emit
    ) -> None:
        selection = None
        if result.status in ("awaiting_input", "running"):
            # 화면에 보여준 선택만 제출할 수 있도록 제시 기록을 남기며 읽는다.
            # 같은 요청을 다시 보냈는데 선택 대기 중이면 선택을 다시 보여준다.
            selection = await self.runtime.selection_event(
                user_id, request_id, verify_sources=_checkpoint_sources_available
            )
            if selection is not None:
                result = AgentRunResult("awaiting_input", result.request, result.message)
        failed_files = await self._failed_files(user_id, request_id)
        for event in finished_events(
            result, request_id=request_id, session_id=session_id, selection=selection
        ):
            if failed_files and isinstance(event, ProcessingCompleteEvent):
                event = event.model_copy(update={"failed_attachment_ids": failed_files})
            await emit(event)

    async def _failed_files(self, user_id: str, request_id: str) -> list[str]:
        """요청에 기록된 읽지 못한 첨부 ID(첨부 순서)."""
        row = await self.repository.requests.get_request(user_id, request_id)
        if row is None:
            return []
        failed = set((row.input_meta or {}).get("failed_attachment_ids") or [])
        if not failed:
            return []
        message = await self.repository.messages.get_message(user_id, row.session_id, request_id)
        order = [str(a.get("attachment_id")) for a in (message.attachments if message else [])]
        return [item for item in order if item in failed]

    async def cancel_request(self, user_id: str, session_id: str, request_id: str) -> None:
        """취소 표시를 남긴다. 실행 중이면 실행기가 표시를 보고 멈춘다.

        선택을 기다리는 요청은 실행 중인 작업이 없으므로 여기서 바로 닫는다(편집 제한 해제).
        닫지 못해도(이미 제출·만료 정리 중) 취소 표시로 저장 전에 멈춘다.
        """
        row = await self._request_in_session(user_id, session_id, request_id)
        if not await self.repository.requests.request_cancellation(user_id, request_id):
            raise RequestNotFoundError()
        if row.status != "running":
            return
        try:
            await self.runtime.cancel_waiting(user_id, request_id)
        except Exception:
            logger.exception("선택 대기 요청을 중지하지 못했습니다.")

    async def get_messages(
        self,
        user_id: str,
        session_id: str,
        *,
        cursor: str | None,
        limit: int,
    ) -> MessagesResponse:
        """재접속 시 지난 대화를 이어서 보여줄 때 조회한다."""
        await self.require_session(user_id, session_id)
        parsed_cursor = None
        if cursor is not None:
            try:
                parsed_cursor = int(cursor)
            except ValueError as exc:
                raise InvalidRequestError("cursor 형식이 올바르지 않습니다.") from exc

        rows, next_cursor = await self.repository.messages.list_messages(
            user_id, session_id, cursor=parsed_cursor, limit=limit
        )
        return MessagesResponse(
            messages=[
                MessageItem(
                    request_id=row.request_id,
                    user_message=row.user_message,
                    ai_responses=row.ai_responses,
                    attachments=[
                        {
                            **item,
                            "failed": str(item.get("attachment_id")) in row.failed_attachment_ids,
                        }
                        for item in row.attachments
                    ],
                    status=row.status,
                    can_revert=row.can_revert,
                    channel=row.channel,
                    created_at=row.created_at.isoformat(),
                    selection=_selection_result({"selection_result": row.selection_result}),
                )
                for row in rows
            ],
            next_cursor=str(next_cursor) if next_cursor is not None else None,
        )


def _can_retry(row: RequestRow) -> bool:
    """재시도할 수 있는 실패이고 재시도 기간이 남았는지."""
    return (
        row.status == "failed"
        and row.retryable
        and row.retry_expires_at is not None
        and row.retry_expires_at > datetime.now(UTC)
    )


def _to_request_state(row: RequestRow) -> RequestStateResponse:
    suggestion = None
    if row.suggestion:
        suggestion = SuggestionInfo(
            gap=row.suggestion.get("gap"), message=row.suggestion.get("message", "")
        )

    error = None
    if row.error:
        error = RequestErrorInfo(
            code=row.error.get("code", "internal_error"),
            failed_node=row.error.get("failed_node") or row.failed_node,
            retryable=_can_retry(row),
            message=row.error.get("message", ""),
        )

    return RequestStateResponse(
        request_id=row.request_id,
        status=row.status,
        result=row.result,
        suggestion=suggestion,
        error=error,
    )


_service: ExperienceMapService | None = None


def get_service() -> ExperienceMapService:
    """조회 서비스 싱글톤을 반환한다."""
    global _service
    if _service is None:
        _service = ExperienceMapService()
    return _service


def set_service(service: ExperienceMapService | None) -> None:
    """테스트에서 조회 서비스를 주입하거나 초기화한다."""
    global _service
    _service = service
