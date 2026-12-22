"""프로그램 설명: 요청과 사용자 원문·최종 답변의 원자적 저장

작성자: 최진혁
최초 작성일: 2026.12.16
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | 원문 선저장·중복 방지·요청과 대화의 종료 연결 [FO-247] |
| 2026.12.17 | 최진혁 | 같은 소유자의 만료된 취소 요청 원자적 정리 [FO-247] |
| 2026.12.21 | 최진혁 | 저장된 요청·원문으로 접수 입력 복원(stored_turn) [FO-252] |
| 2026.12.21 | 최진혁 | 실패 원인별 재시도 허용 기록, 실패 요청 재시도 확보(reopen_turn) [FO-252] |
"""

import hashlib
import json
from dataclasses import dataclass
from typing import Annotated, Any, Literal, Self
from uuid import UUID

import asyncpg
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from features.experience_agent.agent.retry_policy import is_retryable
from features.experience_agent.errors import IdempotencyKeyReusedError, SessionNotFoundError
from features.experience_agent.integrations.contracts import CommitResult
from features.experience_agent.storage.messages import MessageRepository
from features.experience_agent.storage.models import MessageRow, RequestRow
from features.experience_agent.storage.requests import (
    REQUEST_COLUMNS,
    ClaimOutcome,
    RequestRepository,
    _require_token,
)

DecimalId = Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]*$")]


class TurnAttachment(BaseModel):
    """서버가 연결을 확인한 첨부 참조이며 URL·파일 본문은 저장하지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    attachment_id: UUID
    filename: str = Field(min_length=1)
    content_type: str = Field(min_length=1)


class TurnInput(BaseModel):
    """인증된 서버가 구성하는 현재 요청의 원문과 순서 있는 첨부 목록."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    user_id: DecimalId
    session_id: UUID
    activity_id: DecimalId
    request_id: UUID
    user_message: str | None
    attachments: tuple[TurnAttachment, ...] = Field(default=(), max_length=5)
    channel: Literal["WEB", "KAKAO"] = "WEB"
    view: Literal["map", "list"] | None = None

    @model_validator(mode="after")
    def validate_input(self) -> Self:
        """빈 요청·첨부 중복을 거절하고 사용자 원문은 변경하지 않는다."""
        if not (self.user_message and self.user_message.strip()) and not self.attachments:
            raise ValueError("사용자 원문 또는 첨부가 필요합니다.")
        ids = [item.attachment_id for item in self.attachments]
        if len(set(ids)) != len(ids):
            raise ValueError("같은 첨부 ID를 중복 전달할 수 없습니다.")
        return self

    def request_hash(self) -> str:
        """원문·소속·채널·첨부 순서가 같은 재전송만 같은 해시로 판정한다."""
        data = json.dumps(
            self.model_dump(mode="json"), ensure_ascii=False, sort_keys=True, separators=(",", ":")
        )
        return hashlib.sha256(data.encode("utf-8")).hexdigest()


def stored_turn(row: RequestRow, message: MessageRow) -> TurnInput | None:
    """저장된 요청·원문으로 접수 당시 입력을 다시 만든다. 해시가 다르면 None."""
    meta = row.input_meta or {}
    try:
        turn = TurnInput(
            user_id=row.user_id,
            session_id=row.session_id,
            activity_id=meta["activity_id"],
            request_id=row.request_id,
            user_message=message.user_message,
            attachments=tuple(TurnAttachment.model_validate(item) for item in message.attachments),
            channel=meta.get("channel", "WEB"),
            view=meta.get("view"),
        )
    except (KeyError, TypeError, ValueError):
        return None
    return turn if turn.request_hash() == row.request_hash else None


@dataclass(frozen=True)
class TurnStartResult:
    """새 실행 확보 여부와 기존 또는 새로 선저장한 대화 참조."""

    outcome: ClaimOutcome
    request: RequestRow | None
    message: MessageRow | None


@dataclass(frozen=True)
class TurnFinishResult:
    """같은 트랜잭션에서 종료한 요청과 대화."""

    request: RequestRow
    message: MessageRow


class TurnRepository:
    """DB 처리 동안만 잠그며 LLM·도구·외부 HTTP는 트랜잭션 밖에서 실행한다."""

    def __init__(self, pool: asyncpg.Pool, *, lease_seconds: int | None = None) -> None:
        self._pool = pool
        self._lease_seconds = lease_seconds

    async def begin_turn(self, turn: TurnInput) -> TurnStartResult:
        """요청 확보와 원문 선저장을 함께 확정하고 재전송 시 재실행하지 않는다."""
        async with self._pool.acquire() as conn, conn.transaction():
            activity_id = await self._lock_session(conn, turn.user_id, str(turn.session_id))
            if activity_id != turn.activity_id:
                raise SessionNotFoundError()
            requests = RequestRepository(conn, lease_seconds=self._lease_seconds)
            messages = MessageRepository(conn)
            claim = await requests.claim_request(
                turn.user_id,
                str(turn.session_id),
                str(turn.request_id),
                turn.request_hash(),
                input_meta={
                    "activity_id": turn.activity_id,
                    "channel": turn.channel,
                    "attachment_ids": [str(item.attachment_id) for item in turn.attachments],
                    "view": turn.view,
                },
            )
            if claim.outcome is ClaimOutcome.HASH_MISMATCH:
                raise IdempotencyKeyReusedError()
            message = (
                await messages.get_message(turn.user_id, str(turn.session_id), str(turn.request_id))
                if claim.request is not None
                else None
            )
            if claim.outcome is not ClaimOutcome.CLAIMED:
                return TurnStartResult(claim.outcome, claim.request, message)
            if message is not None:
                # 요청 없이 남은 과거 원문을 새 실행으로 덮어쓰지 않는다.
                raise IdempotencyKeyReusedError()
            message = await messages._insert_pending(
                turn.user_id,
                str(turn.session_id),
                str(turn.request_id),
                user_message=turn.user_message,
                attachments=[item.model_dump(mode="json") for item in turn.attachments],
                channel=turn.channel,
            )
            return TurnStartResult(claim.outcome, claim.request, message)

    async def reopen_turn(
        self, user_id: str, session_id: str, request_id: str
    ) -> TurnStartResult | None:
        """재시도할 수 있는 실패 요청과 그 대화 행을 함께 실행 중으로 되돌린다. 못 하면 None."""
        async with self._pool.acquire() as conn, conn.transaction():
            if await self._lock_session(conn, user_id, session_id) is None:
                raise SessionNotFoundError()
            requests = RequestRepository(conn, lease_seconds=self._lease_seconds)
            request = await requests.reopen_for_retry(user_id, session_id, request_id)
            if request is None:
                return None
            message = await MessageRepository(conn)._reopen(user_id, session_id, request_id)
            if message is None:
                raise ValueError("재시도할 대화 행이 없습니다. 재시도를 취소합니다.")
            return TurnStartResult(ClaimOutcome.CLAIMED, request, message)

    async def complete_turn(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        owner_token: str,
        ai_responses: list[str],
        commit_result: CommitResult | None = None,
        suggestion: dict[str, Any] | None = None,
        fallback_message: str | None = None,
        allow_cancelled_commit: bool = False,
    ) -> TurnFinishResult | None:
        """저장 성공 결과 또는 조회 답변을 같은 대화 행에 기록하고 요청을 완료한다."""
        return await self._finish_turn(
            user_id,
            session_id,
            request_id,
            owner_token=owner_token,
            status="completed",
            ai_responses=ai_responses,
            commit_result=commit_result,
            suggestion=suggestion,
            fallback_message=fallback_message,
            allow_cancelled_commit=allow_cancelled_commit,
        )

    async def fail_turn(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        owner_token: str,
        ai_responses: list[str],
        error: dict[str, Any],
        failed_node: str | None = None,
    ) -> TurnFinishResult | None:
        """실패·중단 안내를 같은 행에 남기며 원문과 첨부 참조는 유지한다."""
        if not isinstance(error.get("code"), str) or not error["code"].strip():
            raise ValueError("실패 원인 code가 필요합니다.")
        return await self._finish_turn(
            user_id,
            session_id,
            request_id,
            owner_token=owner_token,
            status="failed",
            ai_responses=ai_responses,
            error=error,
            failed_node=failed_node,
        )

    async def fail_cancelled_turn(
        self, user_id: str, session_id: str, request_id: str, *, owner_token: str
    ) -> TurnFinishResult | None:
        """만료된 lease라도 동일 토큰이 소유한 취소 요청만 원자적으로 종료한다."""
        message = "Studio 실행이 중단되었습니다. 다시 요청해 주세요."
        return await self._finish_turn(
            user_id,
            session_id,
            request_id,
            owner_token=owner_token,
            status="failed",
            ai_responses=[message],
            error={"code": "cancelled", "message": message},
            allow_expired_lease=True,
        )

    async def _finish_turn(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        owner_token: str,
        status: Literal["completed", "failed"],
        ai_responses: list[str],
        commit_result: CommitResult | None = None,
        suggestion: dict[str, Any] | None = None,
        fallback_message: str | None = None,
        error: dict[str, Any] | None = None,
        failed_node: str | None = None,
        allow_expired_lease: bool = False,
        allow_cancelled_commit: bool = False,
    ) -> TurnFinishResult | None:
        """소속·실행권을 확인하고 요청 종료와 답변 갱신 중 하나라도 실패하면 롤백한다."""
        _require_token(owner_token)
        if allow_cancelled_commit and (status != "completed" or commit_result is None):
            raise ValueError("취소 후 완료에는 확인된 저장 결과가 필요합니다.")
        if not ai_responses or any(
            not isinstance(text, str) or not text.strip() for text in ai_responses
        ):
            raise ValueError("사용자에게 전달할 최종 답변이 필요합니다.")
        async with self._pool.acquire() as conn, conn.transaction():
            activity_id = await self._lock_session(conn, user_id, session_id)
            if activity_id is None:
                return None
            record = await conn.fetchrow(
                f"SELECT {REQUEST_COLUMNS} FROM ai_experience_request "
                "WHERE user_id=$1 AND session_id=$2 AND request_id=$3 FOR UPDATE",
                int(user_id),
                UUID(session_id),
                UUID(request_id),
            )
            if record is None:
                return None
            request = RequestRow.from_record(record)
            requests = RequestRepository(conn, lease_seconds=self._lease_seconds)
            if status == "completed":
                if commit_result is not None:
                    self._validate_commit(request, activity_id, commit_result)
                finished = await requests.mark_request_completed(
                    user_id,
                    request_id,
                    owner_token=owner_token,
                    result=commit_result.model_dump(mode="json") if commit_result else None,
                    committed_version=commit_result.map_version if commit_result else None,
                    committed_activity_version=commit_result.activity_version
                    if commit_result
                    else None,
                    suggestion=suggestion,
                    fallback_message=fallback_message,
                    allow_cancelled_commit=allow_cancelled_commit,
                )
            else:
                if request.cancel_requested:
                    error = {"code": "cancelled", "message": "요청이 중단되었습니다."}
                    ai_responses = [error["message"]]
                    failed_node = None
                finished = await requests.mark_request_failed(
                    user_id,
                    request_id,
                    owner_token=owner_token,
                    error=error or {},
                    failed_node=failed_node,
                    retryable=is_retryable((error or {}).get("code")),
                    allow_expired_lease=allow_expired_lease,
                )
            if finished is None:
                return None
            message = await MessageRepository(conn)._finish(
                user_id,
                session_id,
                request_id,
                status=status,
                ai_responses=ai_responses,
                can_revert=commit_result.can_revert
                if commit_result
                else (False if status == "completed" else None),
            )
            if message is None:
                raise ValueError("종료할 선저장 대화가 없습니다. 요청 종료를 취소합니다.")
            return TurnFinishResult(finished, message)

    @staticmethod
    async def _lock_session(
        conn: asyncpg.Connection,
        user_id: str,
        session_id: str,
    ) -> str | None:
        """세션을 먼저 잠가 접수·종료와 활동 삭제 사이의 DB 변경을 직렬화한다."""
        block_id = await conn.fetchval(
            "SELECT block_id FROM ai_experience_session "
            "WHERE user_id=$1 AND session_id=$2 FOR UPDATE",
            int(user_id),
            UUID(session_id),
        )
        return str(block_id) if block_id is not None else None

    @staticmethod
    def _validate_commit(request: RequestRow, activity_id: str, result: CommitResult) -> None:
        """다른 요청·활동의 결과와 기준 활동 버전이 맞지 않는 저장 결과를 거절한다."""
        if UUID(result.request_id) != UUID(request.request_id) or result.activity_id != activity_id:
            raise ValueError("저장 결과의 요청·활동이 현재 요청과 일치하지 않습니다.")
        if (
            request.base_activity_version is None
            or result.previous_activity_version != request.base_activity_version
            or result.activity_version != request.base_activity_version + 1
            or result.map_version != result.previous_version + 1
        ):
            raise ValueError("저장 결과의 활동 버전·전체 맵 버전을 확인해야 합니다.")
