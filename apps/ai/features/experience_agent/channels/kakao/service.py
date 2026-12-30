"""프로그램 설명: 카카오 요청의 접수·실행·답장·완료 통지

접수만 하고 바로 응답한 뒤 뒤에서 웹 채팅과 같은 실행기로 처리한다.

- 카카오 답장 주소는 한 번만, 약 50초 안에만 쓸 수 있다. 45초까지 끝나지 않으면
  "아직 정리 중" 안내에 쓰고 정리는 끝까지 이어 간다. 결과는 웹에서 확인한다.
- 메인 서버의 대화 잠금(5분)이 풀려도 정리는 계속한다. 약 30분이 지나면 멈춰 버린 것으로 보고 중지한다.
- 경험이 여러 개면 번호 목록을 보내고, 다음 메시지의 번호로 이어서 정리한다.
- 진행 상태는 DB에 남겨 서버가 다시 켜져도 이어받는다. 이미 시작한 요청은 다시 실행하지 않고
  실제 결과만 확인한다.

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 새 에이전트 실행, 45초 안내, 번호 선택, 재시작 복구 연결 [FO-258] |
| 2026.12.29 | 최진혁 | 고르는 중에는 번호와 버튼만 받기, 작업 취소와 끝난 목록의 버튼 안내, 웹에서 시작한 선택 막기, 목록을 보내지 못한 요청의 실패 처리 추가 [FO-281] |
| 2026.12.30 | 최진혁 | 카카오가 번호 목록을 거절하면 실패 안내 전송, 시간이 지난 선택을 닫지 않고 정리 중으로 안내, 실패 문구 통일 [FO-281] |
"""

import asyncio
import hashlib
import json
import logging
from collections.abc import Awaitable, Callable
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel

from app.schemas.experience_map import ErrorEvent
from features.experience_agent.agent.runtime import AgentRunResult
from features.experience_agent.api.service import ExperienceMapService, get_service
from features.experience_agent.channels.kakao import callback, config
from features.experience_agent.channels.kakao.kakao_notify import KakaoMainNotifier
from features.experience_agent.channels.kakao.schemas import (
    KakaoTurnRequest,
    KakaoTurnStatusResponse,
    Outcome,
)
from features.experience_agent.channels.kakao.selection import (
    GUIDE,
    QUESTION,
    RETRY,
    RETRY_GUIDE,
    is_button,
    overlap_notice,
    read_selection_reply,
    selection_text,
)
from features.experience_agent.errors import (
    ExperienceMapError,
    IdempotencyKeyReusedError,
    InvalidRequestError,
    KakaoNotConfiguredError,
    SessionNotFoundError,
)
from features.experience_agent.storage.kakao import (
    WORKER_LEASE_SECONDS,
    AcceptOutcome,
    KakaoTurnStore,
    TurnRow,
    get_store,
)
from features.experience_agent.storage.models import RequestRow
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
)

logger = logging.getLogger(__name__)

SendCallback = Callable[[str, dict[str, Any]], Awaitable[str]]

BUSY_TEXT = "이전 요청을 정리하고 있어요.\n정리가 끝난 뒤 활동을 변경하거나 새 내용을 보내 주세요."
WEB_BUSY_TEXT = (
    "「{name}」 활동을 웹에서 정리하고 있어요.\n"
    "작업이 끝난 뒤 새 내용을 보내 주세요. 다른 활동을 정리하려면 /활동변경을 입력해 주세요."
)
UNNAMED_ACTIVITY = "이름 없는 활동"
SELECTION_CANCELLED_TEXT = "경험 정리 작업을 취소했어요.\n새로운 경험이나 요청을 보내 주세요."
SELECTION_UNDELIVERED_TEXT = "경험 선택 안내를 전달하지 못했어요.\n웹에서 다시 시도해 주세요."
TOO_LONG_TEXT = "한 번에 확인할 내용이 너무 많아요.\n내용을 나눠서 보내 주세요."
SELECTION_CLOSED_TEXT = (
    "지금은 해당 경험 선택 요청에 응답할 수 없어요.\n"
    "현재 선택할 경험 목록이 있다면 해당 목록에서 선택해 주세요."
)


@dataclass(frozen=True)
class Reply:
    """턴의 결과와 카카오에 보낼 답장(None이면 보내지 않음). FAILED면 메인 서버가 사용량을 돌려준다."""

    outcome: Outcome
    payload: dict[str, Any] | None


def compute_request_hash(session_id: str, request: KakaoTurnRequest) -> str:
    """같은 요청이 다시 왔는지 판정하는 값. 세션과 모든 본문 필드를 포함한다."""
    data = {"session_id": session_id, **request.model_dump(mode="json")}
    raw = json.dumps(data, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(raw.encode()).hexdigest()


def _seconds_until(deadline: datetime, offset: float = 0.0) -> float:
    return max(0.0, (deadline - datetime.now(UTC)).total_seconds() + offset)


async def _finished_within(job: asyncio.Task, seconds: float) -> bool:
    done, _ = await asyncio.wait({job}, timeout=seconds)
    return bool(done)


class KakaoTurnService:
    """카카오 턴 하나를 접수부터 완료 통지까지 책임진다."""

    def __init__(
        self,
        *,
        store: KakaoTurnStore | None = None,
        experience: ExperienceMapService | None = None,
        notifier: KakaoMainNotifier | None = None,
        send_callback: SendCallback | None = None,
    ) -> None:
        self._store = store
        self._experience = experience
        self._notifier = notifier or KakaoMainNotifier()
        self._send = send_callback or callback.send_callback
        self._jobs: dict[str, asyncio.Task[None]] = {}
        self._recovery: asyncio.Task[None] | None = None

    @property
    def store(self) -> KakaoTurnStore:
        return self._store or get_store()

    @property
    def experience(self) -> ExperienceMapService:
        return self._experience or get_service()

    # ===== 접수·조회 =====

    async def accept(self, session_id: str, request: KakaoTurnRequest) -> TurnRow:
        """확인을 마친 요청을 DB에 남기고 뒤에서 실행한다. 같은 요청이 다시 오면 실행하지 않는다."""
        try:
            config.get_web_experience_url()
            store = self.store
        except (ValueError, RuntimeError) as exc:
            raise KakaoNotConfiguredError() from exc
        try:
            callback.validate_callback_url(request.callback_url)
        except ValueError as exc:
            raise InvalidRequestError(str(exc)) from None
        if not (request.user_id.isascii() and request.user_id.isdecimal()):
            raise InvalidRequestError("user_id 형식이 올바르지 않습니다.")
        session = await self.experience.repository.sessions.get_session(request.user_id, session_id)
        if session is None or session.block_id != request.block_id:
            raise SessionNotFoundError()
        outcome, row = await store.accept(
            session_id=session_id,
            request_hash=compute_request_hash(session_id, request),
            **request.model_dump(),
        )
        if outcome is AcceptOutcome.MISMATCH:
            raise IdempotencyKeyReusedError()
        if outcome is AcceptOutcome.CREATED:
            self._spawn(row.request_id)
        return row

    async def get_status(self, request_id: str, user_id: str) -> KakaoTurnStatusResponse | None:
        row = await self.store.get(request_id, user_id)
        if row is None:
            return None
        return KakaoTurnStatusResponse(
            request_id=row.request_id,
            state=row.state,
            delivery_status=row.delivery_status,
        )

    # ===== 뒤에서 도는 작업 =====

    def start(self) -> None:
        """서버가 켜질 때 끝내지 못한 요청을 찾아 이어받기 시작한다."""
        if self._recovery is None:
            self._recovery = asyncio.create_task(self._recovery_loop())

    async def shutdown(self) -> None:
        """실행을 멈추고 실행권을 돌려놓아 다음 서버가 바로 이어받게 한다."""
        tasks = [*self._jobs.values(), *([self._recovery] if self._recovery else [])]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self._recovery = None

    async def _recovery_loop(self) -> None:
        while True:
            try:
                await self.recover()
            except Exception as error:
                logger.error("카카오 요청을 이어받지 못했습니다 (%s)", type(error).__name__)
            await asyncio.sleep(config.RECOVERY_INTERVAL_SECONDS)

    async def recover(self) -> None:
        """끝나지 않았거나 완료를 알리지 못한 요청을 이어받는다."""
        for request_id in await self.store.list_recoverable():
            self._spawn(request_id)

    def _spawn(self, request_id: str) -> None:
        if request_id in self._jobs:
            return
        task = asyncio.create_task(self._work(request_id))
        self._jobs[request_id] = task
        task.add_done_callback(lambda _: self._jobs.pop(request_id, None))

    async def _work(self, request_id: str) -> None:
        """실행권을 얻은 한 곳만 처리한다. 오류는 종류만 남기고 다음 복구에서 이어받는다."""
        row = None
        keeper = None
        try:
            row = await self.store.claim_worker(request_id)
            if row is None:
                return
            keeper = asyncio.create_task(self._keep_worker(row))
            await self._advance(row)
        except Exception as error:
            # 콜백 URL·사용자 원문이 섞일 수 있어 오류 종류만 남긴다.
            logger.error(
                "카카오 요청 처리 실패 (request_id=%s, %s)", request_id, type(error).__name__
            )
        finally:
            if keeper is not None:
                keeper.cancel()
            if row is not None and row.worker_token:
                with suppress(Exception):
                    await self.store.release_worker(request_id, row.worker_token)

    async def _keep_worker(self, row: TurnRow) -> None:
        """오래 걸려도 다른 서버가 같은 요청을 잡지 않게 실행권을 이어 간다."""
        while True:
            await asyncio.sleep(WORKER_LEASE_SECONDS / 3)
            with suppress(Exception):
                await self.store.renew_worker(row.request_id, row.worker_token or "")

    # ===== 진행 =====

    async def _advance(self, row: TurnRow) -> None:
        """남은 단계부터 이어서 결과 확정 → 답장 → 상태 공개 → 완료 통지까지 진행한다."""
        if row.state == "COMMIT_UNKNOWN":
            outcome = await self._checked_outcome(row)
            if outcome is None or not await self.store.resolve_commit_unknown(
                row.request_id, row.worker_token or "", outcome
            ):
                return
        elif row.outcome is None and row.state == "RUNNING":
            reply = await self._reply_for(row)
            if reply is None:
                # 아직 결과를 모른다. 기다리는 사용자에게는 안내만 먼저 보낸다.
                await self._send_interim(row)
                return
            deliverable = await self._deliverable(row)
            if not await self.store.record_outcome(
                row.request_id,
                row.worker_token or "",
                outcome=reply.outcome,
                # 보내지 못하는 답은 남기지 않는다. 선택 목록을 보여 줬는지도 이 값으로 안다.
                reply_payload=reply.payload if deliverable else None,
            ):
                return
        await self._finish(row.request_id)

    async def _finish(self, request_id: str) -> None:
        row = await self.store.get(request_id)
        if row is None:
            return
        outcome = row.state
        if row.state == "RUNNING":
            outcome = row.outcome or row.state
            await self._deliver(row)
            if outcome == "SUCCEEDED" and await self._list_undelivered(row):
                outcome = "FAILED"
                await self._notice_undelivered(row)
            await self.store.publish_state(request_id, outcome)
        if outcome == "COMMIT_UNKNOWN" or row.complete_notified:
            return
        fresh = await self.store.get(request_id) or row
        if await self._notifier.notify_turn_complete(
            user_id=row.user_id,
            request_id=request_id,
            outcome="SUCCEEDED" if outcome == "SUCCEEDED" else "FAILED",
            delivery_status=fresh.delivery_status,
        ):
            await self.store.mark_complete_notified(request_id)

    async def _list_undelivered(self, row: TurnRow) -> bool:
        """번호 목록을 보내지 못했으면 선택을 닫는다. 그사이 웹에서 골랐으면 닫지 않는다."""
        if await self._delivered(row.request_id, row.user_id):
            return False
        target = await self._target(row)
        if target is not None and target.status == "running":
            await self.experience.runtime.fail_undelivered_selection(
                target.user_id, target.request_id
            )
            target = await self._target(row)
        return target is not None and target.status == "failed"

    async def _notice_undelivered(self, row: TurnRow) -> None:
        """카카오가 목록을 거절했으면 실패 안내를 보내 본다. 전달 상태는 목록 기준이라 바꾸지 않는다."""
        fresh = await self.store.get(row.request_id)
        if (
            row.callback_url is not None
            and fresh is not None
            and fresh.delivery_status == "FAIL"
            and _seconds_until(row.expires_at) > 0
        ):
            url = config.get_web_experience_url()
            payload = callback.build_failure_payload(url, SELECTION_UNDELIVERED_TEXT)
            await self._send(row.callback_url, payload)

    async def _reply_for(self, row: TurnRow) -> Reply | None:
        """새 요청이면 실행하고, 이미 시작한 요청이면 결과만 확인한다. 아직 모르면 None."""
        if await self._target(row) is not None:
            return await self._settled_reply(row)
        if _seconds_until(row.expires_at, -config.INTERIM_MARGIN_SECONDS) <= 0:
            # 시작하지 못한 채 답장 기한이 지났다. 늦게 실행하지 않고 사용량을 돌려준다.
            return self._failure()
        job = asyncio.create_task(self._execute(row))
        try:
            if not await _finished_within(
                job, _seconds_until(row.expires_at, -config.INTERIM_MARGIN_SECONDS)
            ):
                await self._send_interim(row)
                if not await _finished_within(
                    job, _seconds_until(row.expires_at, config.STOP_AFTER_EXPIRY_SECONDS)
                ):
                    await self._stop(row)
                    if not await _finished_within(job, config.STOP_GRACE_SECONDS):
                        return None
            return job.result()
        finally:
            if not job.done():
                job.cancel()
            await asyncio.gather(job, return_exceptions=True)

    async def _stop(self, row: TurnRow) -> None:
        """저장을 이미 보냈으면 그대로 두고, 아니면 저장 전에 멈추게 한다."""
        logger.warning("카카오 요청이 오래 걸려 중지합니다 (request_id=%s)", row.request_id)
        with suppress(ExperienceMapError):
            target = await self._target(row)
            if target is not None:
                await self.experience.cancel_request(row.user_id, row.session_id, target.request_id)

    async def _execute(self, row: TurnRow) -> Reply | None:
        """선택을 기다리는 중이면 답으로 읽고, 아니면 새 채팅으로 실행한다."""
        try:
            reply, handled = await self._answer_selection(row)
            if handled:
                return reply
            turn = await self.experience.prepare_chat(
                row.user_id,
                row.session_id,
                row.request_id,
                user_message=row.utterance,
                view=None,
                attachment_ids=(),
                channel="KAKAO",
            )
            events: list[BaseModel] = []
            result = await self.experience.run_chat(turn, _collect(events))
            return await self._to_reply(row, result, events)
        except ExperienceMapError as error:
            return self._failure(error.code)
        except Exception as error:
            logger.error(
                "카카오 요청 실행 실패 (request_id=%s, %s)", row.request_id, type(error).__name__
            )
            target = await self._target(row)
            return self._failure() if target is None else await self._reply_from(row, target)

    async def _answer_selection(self, row: TurnRow) -> tuple[Reply | None, bool]:
        """번호 목록을 기다리는 중이면 답을 처리한다. 새 요청이면 (None, False)."""
        cancel = is_button(row.utterance, callback.CANCEL)
        button = cancel or is_button(row.utterance, callback.SELECT_ALL)
        running = await self.experience.running_request(row.user_id, row.session_id)
        if running is None:
            # 이미 끝난 목록의 버튼은 새 채팅으로 실행하지 않는다.
            return (self._notice(SELECTION_CLOSED_TEXT), True) if button else (None, False)
        request, event = running
        if event is None:
            # 고르는 시간이 지났거나 정리 중이다. 번호도 보통 채팅처럼 진행 중 안내를 받는다.
            return (self._notice(SELECTION_CLOSED_TEXT), True) if button else (None, False)
        if await self._from_web(request):
            # 웹에서 시작한 선택은 카카오에서 고르거나 취소하지 않는다.
            return await self._busy(row, request), True

        link = self.experience.repository.requests.link_kakao_turn
        if not await self._was_shown(request):
            # 웹에서 다시 시도한 목록이라 카카오에서는 보지 못했다. 번호로 답해도 고른 것으로 보지 않고 먼저 보여 준다.
            await link(row.user_id, request.request_id, row.request_id)
            return self._selection("FAILED", event), True
        answer = read_selection_reply(row.utterance, event)
        await link(row.user_id, request.request_id, row.request_id)
        if answer.kind == "cancel":
            return await self._cancel_selection(row, request), True
        if answer.kind == "invalid":
            return self._selection("FAILED", event, RETRY), True
        events: list[BaseModel] = []
        result = await self.experience.submit_selection(
            row.user_id,
            row.session_id,
            request.request_id,
            SelectionSubmission(
                selection_id=event.selection_id, candidate_ids=answer.candidate_ids
            ),
            _collect(events),
        )
        if result.code == "selection_overlap":
            ids = (result.detail or {}).get("candidate_ids") or ()
            return self._selection("FAILED", event, overlap_notice(event, ids)), True
        if result.code == "selection_unavailable" and await self._expired_unclaimed(row):
            return self._notice(BUSY_TEXT), True
        return await self._to_reply(row, result, events), True

    async def _cancel_selection(self, row: TurnRow, request: RequestRow) -> Reply | None:
        """저장 없이 선택을 닫는다. 그사이 웹에서 골라 정리가 시작됐으면 그 결과를 알린다."""
        if await self.experience.runtime.cancel_waiting(row.user_id, request.request_id):
            return self._notice(SELECTION_CANCELLED_TEXT)
        target = await self._target(row)
        if target is not None and (target.error or {}).get("code") == "cancelled":
            return self._notice(SELECTION_CANCELLED_TEXT)  # 그사이 웹에서도 취소했다.
        return self._failure() if target is None else await self._reply_from(row, target)

    async def _expired_unclaimed(self, row: TurnRow) -> bool:
        """답을 읽는 사이 시간이 지나 접수되지 않았는지. 이 선택은 모든 경험으로 정리된다."""
        target = await self._target(row)
        return (
            target is not None
            and target.status == "running"
            and not (target.input_meta or {}).get("selection_submission")
            and await self.experience.waiting_selection(row.user_id, target.request_id) is None
        )

    async def _from_web(self, request: RequestRow) -> bool:
        """웹에서 시작한 요청인지. 카카오에서 시작한 요청은 같은 ID의 카카오 기록이 있다."""
        return await self.store.get(request.request_id, request.user_id) is None

    async def _busy(self, row: TurnRow, request: RequestRow | None) -> Reply:
        """같은 활동의 작업이 끝나지 않아 새 요청을 받지 않는다는 안내."""
        if request is None or not await self._from_web(request):
            return self._notice(BUSY_TEXT)
        activity = await self.experience.runtime.map_reader.get_current_activity(
            row.user_id, row.block_id
        )
        return self._notice(WEB_BUSY_TEXT.format(name=activity.name.strip() or UNNAMED_ACTIVITY))

    async def _was_shown(self, request: RequestRow) -> bool:
        """이 선택 목록이 카카오에 전달됐는지. 웹에서 다시 시도해 만든 목록은 전달된 적이 없다."""
        turn_id = (request.input_meta or {}).get("kakao_turn_id") or request.request_id
        return await self._delivered(turn_id, request.user_id)

    async def _delivered(self, turn_id: str, user_id: str) -> bool:
        """안내가 아니라 결과를 담은 답장이 전달됐는지. 전달됐을 수 있으면 True."""
        turn = await self.store.get(turn_id, user_id)
        return (
            turn is not None
            and turn.reply_payload is not None
            and turn.delivery_status in ("SUCCESS", "UNKNOWN")
        )

    # ===== 결과 읽기 =====

    async def _to_reply(
        self, row: TurnRow, result: AgentRunResult, events: list[BaseModel]
    ) -> Reply | None:
        for event in events:
            if isinstance(event, SelectionRequiredEvent):
                return self._selection("SUCCEEDED", event)
        if result.status == "running" and result.request is None:
            latest = await self.experience.repository.requests.get_latest_request(
                row.user_id, row.session_id
            )
            return await self._busy(row, latest)
        target = await self._target(row)
        if target is not None:
            # 맵에 저장됐는지 확인하지 못한 채 멈췄으면 성공·실패를 단정하지 않는다.
            return await self._reply_from(row, target, unknown=result.status == "blocked")
        errors = [event.error.code for event in events if isinstance(event, ErrorEvent)]
        return self._failure(errors[-1] if errors else None)

    async def _reply_from(
        self, row: TurnRow, target: RequestRow, *, unknown: bool = False
    ) -> Reply | None:
        """DB에 확정된 상태만 보고 답장을 만든다. 아직 진행 중이면 None."""
        if target.status == "completed":
            message = await self.experience.repository.messages.get_message(
                target.user_id, target.session_id, target.request_id
            )
            text = callback.build_summary(*(message.ai_responses if message else ()))
            url = config.get_web_experience_url()
            return Reply("SUCCEEDED", callback.build_success_payload(text, url))
        if target.status == "failed":
            return self._failure((target.error or {}).get("code"))
        event = await self.experience.waiting_selection(target.user_id, target.request_id)
        if event is not None:
            # 목록을 만든 턴만 성공이다. 이어서 답한 턴은 아직 고르지 못한 것이라 사용량을 돌려준다.
            made_here = target.request_id == row.request_id
            return self._selection("SUCCEEDED" if made_here else "FAILED", event)
        return self._guide(callback.UNKNOWN_TEXT, "COMMIT_UNKNOWN") if unknown else None

    async def _target(self, row: TurnRow) -> RequestRow | None:
        """이 턴이 실제로 실행한 요청. 번호로 답한 턴은 먼저 기다리던 요청을 가리킨다."""
        return await self.experience.repository.requests.get_by_kakao_turn(
            row.user_id, row.session_id, row.request_id
        )

    async def _settled_target(self, row: TurnRow) -> RequestRow | None:
        """멈춘 요청을 정리한 뒤의 상태. 다시 실행하지 않고 저장 여부부터 확인한다."""
        target = await self._target(row)
        if target is not None and target.status == "running":
            await self.experience.runtime.settle_expired(
                target.user_id, target.request_id, continue_selection=False
            )
            target = await self._target(row)
        return target

    async def _settled_reply(self, row: TurnRow) -> Reply | None:
        target = await self._settled_target(row)
        return self._failure() if target is None else await self._reply_from(row, target)

    async def _checked_outcome(self, row: TurnRow) -> str | None:
        """저장 여부를 확인한 결과. 아직 모르면 None."""
        target = await self._settled_target(row)
        if target is None:
            return "FAILED"
        return {"completed": "SUCCEEDED", "failed": "FAILED"}.get(target.status)

    # ===== 답장 =====

    @staticmethod
    def _failure(code: object = None) -> Reply:
        """실패 문구는 하나로 통일하고, 사용자가 달리 할 일이 있는 실패만 따로 안내한다."""
        if code == "cancelled":
            return Reply("FAILED", None)  # 웹에서 중지한 결과는 웹에서만 보여 준다.
        if code in ("activity_deleted", "session_not_found"):
            return Reply("FAILED", callback.build_activity_gone_payload())
        # 너무 긴 요청은 그대로 다시 시도해도 실패하므로 나눠 달라고 안내한다.
        text = TOO_LONG_TEXT if code == "context_budget_exceeded" else callback.FAILURE_TEXT
        return Reply(
            "FAILED", callback.build_failure_payload(config.get_web_experience_url(), text)
        )

    @staticmethod
    def _guide(text: str, outcome: Outcome = "FAILED") -> Reply:
        return Reply(outcome, callback.build_guide_payload(config.get_web_experience_url(), text))

    @staticmethod
    def _notice(text: str) -> Reply:
        """웹에서 이어 할 일이 없어 버튼을 붙이지 않는 안내."""
        return Reply("FAILED", callback.build_text_payload(text))

    @staticmethod
    def _selection(outcome: Outcome, event: SelectionRequiredEvent, head: str = QUESTION) -> Reply:
        guide = GUIDE if head == QUESTION else RETRY_GUIDE
        return Reply(outcome, callback.build_selection_payload(selection_text(event, head), guide))

    async def _deliverable(self, row: TurnRow) -> bool:
        """답장 주소를 아직 쓰지 않았고 기한이 남았는지."""
        fresh = await self.store.get(row.request_id)
        return (
            fresh is not None
            and fresh.callback_url is not None
            and fresh.delivery_claimed_at is None
            and _seconds_until(fresh.expires_at) > 0
        )

    async def _send_interim(self, row: TurnRow) -> None:
        """정리가 길어질 때의 안내. 한 번뿐인 답장 주소를 여기에 쓴다."""
        if await self._deliverable(row):
            url = config.get_web_experience_url()
            payload = callback.build_guide_payload(url, callback.INTERIM_TEXT)
            await self._send_once(row.request_id, payload)

    async def _deliver(self, row: TurnRow) -> None:
        if row.callback_url is None:
            return
        if row.delivery_claimed_at is not None:
            # 보내던 중 서버가 멈췄다. 전달됐을 수 있어 다시 보내지 않는다.
            await self.store.finish_delivery(row.request_id, "UNKNOWN")
        elif row.reply_payload is None or not await self._deliverable(row):
            await self.store.finish_delivery(row.request_id, "NOT_ATTEMPTED")
        else:
            await self._send_once(row.request_id, row.reply_payload)

    async def _send_once(self, request_id: str, payload: dict[str, Any]) -> None:
        url = await self.store.claim_delivery(request_id)
        if url is not None:
            await self.store.finish_delivery(request_id, await self._send(url, payload))


def _collect(events: list[BaseModel]) -> Callable[[BaseModel], Awaitable[None]]:
    """화면으로 내보내는 대신 이벤트를 모은다."""

    async def emit(event: BaseModel) -> None:
        events.append(event)

    return emit


_service: KakaoTurnService | None = None


def get_kakao_service() -> KakaoTurnService:
    """카카오 서비스 싱글톤을 반환한다."""
    global _service
    if _service is None:
        _service = KakaoTurnService()
    return _service


def set_kakao_service(service: KakaoTurnService | None) -> None:
    """테스트에서 카카오 서비스를 주입하거나 초기화한다."""
    global _service
    _service = service
