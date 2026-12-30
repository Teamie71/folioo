"""프로그램 설명: 요청의 진행 상태·실행권·취소·결과 저장

세션마다 한 번에 하나만 실행되게 하고, 실행권이 끝났거나 취소된 요청이 뒤늦게 완료되는 것을 막는다.
자동으로 다시 실행하지 않는다. 취소는 표시만 남기고, 실행 중인 쪽이 확인해 멈춘다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 카카오 턴이 이어 간 요청을 찾는 기능 추가 [FO-258] |
| 2026.12.28 | 최진혁 | 실행권 유지 시간 공개 [FO-280] |
| 2026.12.30 | 최진혁 | 고르지 않고 시간이 지난 선택 찾기 추가 [FO-281] |
"""

import asyncio
import json
import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum
from typing import Any

import asyncpg

from features.experience_agent.agent.retry_policy import RETRY_WINDOW
from features.experience_agent.config import LEASE_RENEW_INTERVAL_SECONDS, get_settings
from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.storage.models import RequestRow

logger = logging.getLogger(__name__)

EXPIRED_SELECTION_WINDOW = timedelta(hours=24)
"""서버가 스스로 정리하는 선택의 기한. 더 오래된 선택은 웹에서 활동을 열 때만 정리한다."""


REQUEST_COLUMNS = """
    user_id, session_id, request_id, request_hash, status, failed_node,
    retryable, retry_expires_at, lease_expires_at, owner_token, cancel_requested,
    base_map_version, committed_version, base_activity_version, committed_activity_version,
    input_meta, result, suggestion, error,
    fallback_message, created_at, updated_at
"""


def _require_token(owner_token: str | None) -> uuid.UUID:
    """실행권 표식을 UUID 로 바꾼다. 없으면 거부한다.

    **선택 인자로 두면 보호가 조용히 꺼진다.** 호출부가 실수로 빠뜨려도 테스트가
    통과하고, 운영에서만 남의 결과를 덮는다.
    """
    if not owner_token:
        raise ValueError("owner_token 이 필요합니다. 실행권 없이 상태를 바꿀 수 없습니다.")
    return uuid.UUID(owner_token)


class ClaimOutcome(Enum):
    """새 요청 확보 또는 기존 요청 재사용 여부. 자동 재시도는 하지 않는다."""

    CLAIMED = "claimed"
    REPLAY = "replay"
    SESSION_BUSY = "session_busy"
    HASH_MISMATCH = "hash_mismatch"
    RETRY_REQUIRED = "retry_required"


@dataclass(frozen=True)
class ClaimResult:
    outcome: ClaimOutcome
    request: RequestRow | None = None


class RequestRepository:
    """요청 조회·중복 방지·유효한 실행권과 결과를 관리한다."""

    def __init__(
        self, pool: asyncpg.Pool | asyncpg.Connection, *, lease_seconds: int | None = None
    ) -> None:
        self._pool = pool
        self._lease_seconds = (
            lease_seconds if lease_seconds is not None else get_settings().request_lease_seconds
        )

    @property
    def lease_seconds(self) -> int:
        """실행권을 한 번 연장할 때 유지하는 시간(초)."""
        return self._lease_seconds

    async def claim_request(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        request_hash: str,
        input_meta: dict[str, Any] | None = None,
    ) -> ClaimResult:
        """요청을 한 번만 확보한다. 같은 ID의 다른 세션·내용은 거절한다.

        세션당 running 1건 제약은 기존 DB가 강제한다. 만료 요청의 자동 실패,
        기존 실패 요청 재시도 비활성화, 실패 요청 재실행은 여기서 수행하지 않는다.
        """
        existing = await self.get_request(user_id, request_id)
        if existing is not None:
            return self._existing_claim(existing, session_id, request_hash)
        record = await self._pool.fetchrow(
            f"""
            INSERT INTO ai_experience_request
                (user_id, session_id, request_id, request_hash, status,
                 input_meta, lease_expires_at, owner_token)
            SELECT user_id, session_id, $3, $4, 'running',
                   $5::jsonb, clock_timestamp() + make_interval(secs => $6), $7
              FROM ai_experience_session
             WHERE user_id = $1 AND session_id = $2
            ON CONFLICT DO NOTHING
            RETURNING {REQUEST_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
            request_hash,
            json.dumps(input_meta or {}, ensure_ascii=False),
            self._lease_seconds,
            uuid.uuid4(),
        )
        if record is None:
            existing = await self.get_request(user_id, request_id)
            if existing is not None:
                return self._existing_claim(existing, session_id, request_hash)
            owned_session = await self._pool.fetchval(
                "SELECT 1 FROM ai_experience_session WHERE user_id=$1 AND session_id=$2",
                int(user_id),
                uuid.UUID(session_id),
            )
            if owned_session is None:
                raise SessionNotFoundError()
            return ClaimResult(ClaimOutcome.SESSION_BUSY)
        return ClaimResult(ClaimOutcome.CLAIMED, RequestRow.from_record(record))

    @staticmethod
    def _existing_claim(existing: RequestRow, session_id: str, request_hash: str) -> ClaimResult:
        """동시 요청 재조회에도 동일한 소속·내용·상태 판정을 적용한다."""
        if (
            existing.session_id != str(uuid.UUID(session_id))
            or existing.request_hash != request_hash
        ):
            return ClaimResult(ClaimOutcome.HASH_MISMATCH)
        if existing.status == "completed":
            return ClaimResult(ClaimOutcome.REPLAY, existing)
        if existing.status == "failed":
            return ClaimResult(ClaimOutcome.RETRY_REQUIRED, existing)
        return ClaimResult(ClaimOutcome.SESSION_BUSY, existing)

    async def get_request(self, user_id: str, request_id: str) -> RequestRow | None:
        """요청을 조회한다. **소유자가 아니면 `None`이다.**"""
        record = await self._pool.fetchrow(
            f"SELECT {REQUEST_COLUMNS} FROM ai_experience_request "
            "WHERE user_id = $1 AND request_id = $2",
            int(user_id),
            uuid.UUID(request_id),
        )
        return RequestRow.from_record(record) if record else None

    async def get_latest_request(self, user_id: str, session_id: str) -> RequestRow | None:
        """세션의 마지막 요청. `GET /state`와 재시도 허용 판정에 쓴다."""
        record = await self._pool.fetchrow(
            f"SELECT {REQUEST_COLUMNS} FROM ai_experience_request "
            "WHERE user_id = $1 AND session_id = $2 ORDER BY created_at DESC LIMIT 1",
            int(user_id),
            uuid.UUID(session_id),
        )
        return RequestRow.from_record(record) if record else None

    async def claim_resume(
        self, user_id: str, request_id: str, *, owner_token: str
    ) -> RequestRow | None:
        """현재 유효 키의 소유자만 키를 교체하며 같은 키의 동시 복구는 한 번만 허용한다."""
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_request
               SET owner_token=$4, updated_at=now()
             WHERE user_id=$1 AND request_id=$2 AND owner_token=$3
               AND status='running' AND NOT cancel_requested
               AND lease_expires_at > clock_timestamp()
            RETURNING {REQUEST_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(request_id),
            _require_token(owner_token),
            uuid.uuid4(),
        )
        return RequestRow.from_record(record) if record else None

    async def claim_expired(self, user_id: str, request_id: str) -> RequestRow | None:
        """실행권이 만료된 진행 중 요청을 정리하려고 새 키로 확보한다. 한 호출만 성공한다.

        정리(저장 여부 확인·중단 실패 처리) 전용이며 실행을 다시 시작하는 데 쓰지 않는다.
        """
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_request
               SET owner_token=$3, lease_expires_at=clock_timestamp()+make_interval(secs => $4),
                   updated_at=now()
             WHERE user_id=$1 AND request_id=$2 AND status='running'
               AND lease_expires_at <= clock_timestamp()
            RETURNING {REQUEST_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(request_id),
            uuid.uuid4(),
            self._lease_seconds,
        )
        return RequestRow.from_record(record) if record else None

    async def list_expired_selections(self, *, limit: int) -> list[tuple[str, str]]:
        """고르지 않은 채 대기가 끝난 선택의 (사용자, 요청). 오래 방치된 선택은 넣지 않는다.

        카카오에 목록을 보내는 중이면 사용자가 받았는지 아직 몰라 제외한다.
        """
        records = await self._pool.fetch(
            """
            SELECT r.user_id, r.request_id FROM ai_experience_request r
             WHERE r.status = 'running'
               AND r.lease_expires_at <= clock_timestamp()
               AND r.lease_expires_at > clock_timestamp() - make_interval(secs => $1)
               AND r.input_meta ? 'active_selection_id'
               AND NOT r.input_meta ? 'selection_submission'
               AND NOT EXISTS (
                   SELECT 1 FROM ai_kakao_turn t
                    WHERE t.request_id = r.request_id AND t.state IN ('ACCEPTED', 'RUNNING'))
             ORDER BY r.lease_expires_at
             LIMIT $2
            """,
            EXPIRED_SELECTION_WINDOW.total_seconds(),
            limit,
        )
        return [(str(r["user_id"]), str(r["request_id"])) for r in records]

    async def link_kakao_turn(self, user_id: str, request_id: str, turn_id: str) -> None:
        """번호로 답한 카카오 턴이 어느 요청을 이어 갔는지 남겨 재시작 뒤에도 찾게 한다."""
        await self._pool.execute(
            """
            UPDATE ai_experience_request
               SET input_meta = COALESCE(input_meta, '{}'::jsonb)
                                || jsonb_build_object('kakao_turn_id', $3::text),
                   updated_at = now()
             WHERE user_id = $1 AND request_id = $2
            """,
            int(user_id),
            uuid.UUID(request_id),
            turn_id,
        )

    async def get_by_kakao_turn(
        self, user_id: str, session_id: str, turn_id: str
    ) -> RequestRow | None:
        """카카오 턴이 만든 요청이나, 번호로 답해 이어 간 요청을 찾는다."""
        record = await self._pool.fetchrow(
            f"""
            SELECT {REQUEST_COLUMNS} FROM ai_experience_request
             WHERE user_id = $1 AND session_id = $2
               AND (request_id = $3::uuid OR input_meta->>'kakao_turn_id' = ($3::uuid)::text)
             ORDER BY (request_id = $3::uuid) DESC, updated_at DESC
             LIMIT 1
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(turn_id),
        )
        return RequestRow.from_record(record) if record else None

    async def record_selection_result(
        self, user_id: str, request_id: str, *, owner_token: str, result: dict[str, Any]
    ) -> bool:
        """실행권을 가진 쪽만 선택 결과(화면 기록용)를 요청 행에 남긴다."""
        recorded = await self._pool.fetchval(
            """
            UPDATE ai_experience_request
               SET input_meta=jsonb_set(COALESCE(input_meta, '{}'::jsonb),
                                        '{selection_result}', $3::jsonb, true),
                   updated_at=now()
             WHERE user_id=$1 AND request_id=$2 AND status='running'
               AND owner_token=$4::uuid AND lease_expires_at > clock_timestamp()
            RETURNING 1
            """,
            int(user_id),
            uuid.UUID(request_id),
            json.dumps(result, ensure_ascii=False),
            _require_token(owner_token),
        )
        return recorded is not None

    async def record_failed_attachments(
        self, user_id: str, request_id: str, attachment_ids: list[str], *, retry_count: int = 0
    ) -> None:
        """실행에서 읽지 못한 첨부 ID를 요청 행에 합쳐 남긴다(화면의 파일 처리 실패 카드용).

        실행이 끝난 뒤 호출하므로 상태·실행권을 보지 않는다. 같은 요청의 선택 제출처럼
        이어진 실행의 실패도 합친다.
        """
        if not attachment_ids:
            return
        await self._pool.execute(
            """
            UPDATE ai_experience_request
               SET input_meta=jsonb_set(
                       COALESCE(input_meta, '{}'::jsonb), '{failed_attachment_ids}',
                       (SELECT COALESCE(jsonb_agg(DISTINCT v ORDER BY v), '[]'::jsonb)
                          FROM (SELECT jsonb_array_elements_text(
                                       COALESCE(input_meta->'failed_attachment_ids', '[]'::jsonb)
                                   ) AS v
                                UNION SELECT unnest($3::text[])) AS ids),
                       true),
                   updated_at=now()
             WHERE user_id=$1 AND request_id=$2
               AND COALESCE((input_meta->>'retry_count')::int, 0)=$4
            """,
            int(user_id),
            uuid.UUID(request_id),
            [str(uuid.UUID(item)) for item in attachment_ids],
            retry_count,
        )

    async def record_selection_offer(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        request_hash: str,
        activity_id: str,
        activity_version: int,
        selection_id: uuid.UUID,
        fingerprint: str,
        expires_at: datetime,
        expected_active_id: str | None,
    ) -> bool:
        """선택 ID의 내용 식별값을 최초 등록하며 다른 내용으로 덮어쓰지 않는다."""
        if (
            not isinstance(selection_id, uuid.UUID)
            or not isinstance(fingerprint, str)
            or len(fingerprint) != 64
            or any(char not in "0123456789abcdef" for char in fingerprint)
            or (expected_active_id is not None and not isinstance(expected_active_id, str))
            or expires_at.tzinfo is None
            or expires_at.utcoffset() is None
        ):
            raise ValueError("유효한 선택 식별값과 만료 시각이 필요합니다.")
        result = await self._pool.fetchrow(
            """
            UPDATE ai_experience_request r
               SET input_meta = jsonb_set(jsonb_set(
                       COALESCE(r.input_meta, '{}'::jsonb), '{selection_offers}',
                       COALESCE(r.input_meta->'selection_offers', '{}'::jsonb)
                           || jsonb_build_object($7::text, $8::text), true),
                       '{active_selection_id}', to_jsonb($7::text), true),
                   updated_at=now()
              FROM ai_experience_session s
             WHERE r.user_id=$1 AND r.session_id=$2 AND r.request_id=$3
               AND r.request_hash=$4 AND r.base_activity_version=$5
               AND r.status='running' AND NOT r.cancel_requested
               AND s.user_id=r.user_id AND s.session_id=r.session_id AND s.block_id=$6
               AND $9::timestamptz > clock_timestamp()
               AND jsonb_typeof(COALESCE(r.input_meta, '{}'::jsonb))='object'
               AND jsonb_typeof(COALESCE(r.input_meta->'selection_offers', '{}'::jsonb))='object'
               AND NOT COALESCE(r.input_meta, '{}'::jsonb) ? 'selection_submission'
               AND (r.input_meta->>'active_selection_id' IS NOT DISTINCT FROM $10::text
                    OR r.input_meta->>'active_selection_id' = $7::text)
               AND (NOT COALESCE(r.input_meta->'selection_offers', '{}'::jsonb) ? $7::text
                    OR (r.input_meta->'selection_offers'->>$7::text = $8::text
                        AND r.input_meta->>'active_selection_id' = $7::text))
            RETURNING r.request_id
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
            request_hash,
            activity_version,
            int(activity_id),
            str(selection_id),
            fingerprint,
            expires_at,
            expected_active_id,
        )
        return result is not None

    async def claim_selection_submission(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        request_hash: str,
        activity_id: str,
        activity_version: int,
        selection_id: uuid.UUID,
        checkpoint_id: str,
        selection_fingerprint: str,
        selection_expires_at: datetime,
        candidate_ids: tuple[str, ...],
        expected_owner: str,
    ) -> RequestRow | None:
        """호출자가 checkpoint·원문·만료를 검증한 선택을 기록하고 실행권을 확보한다.

        이미 기록된 같은 제출만 기존 실행권이 만료된 뒤 인수할 수 있다.
        이 함수만으로 checkpoint 확인이나 외부 입력 인증을 대신할 수 없다.
        """
        if (
            not isinstance(selection_id, uuid.UUID)
            or not isinstance(checkpoint_id, str)
            or not checkpoint_id.strip()
            or checkpoint_id != checkpoint_id.strip()
            or not isinstance(selection_fingerprint, str)
            or len(selection_fingerprint) != 64
            or any(char not in "0123456789abcdef" for char in selection_fingerprint)
            or not candidate_ids
            or len(set(candidate_ids)) != len(candidate_ids)
            or any(not item or item != item.strip() for item in candidate_ids)
            or selection_expires_at.tzinfo is None
            or selection_expires_at.utcoffset() is None
        ):
            raise ValueError("검증된 선택 ID와 후보 목록이 필요합니다.")
        marker = json.dumps(
            {
                "selection_id": str(selection_id),
                "candidate_ids": sorted(candidate_ids),
                "checkpoint_id": checkpoint_id,
                "fingerprint": selection_fingerprint,
            },
            ensure_ascii=False,
        )
        record = await self._pool.fetchrow(
            """
            UPDATE ai_experience_request r
               SET input_meta=jsonb_set(COALESCE(r.input_meta, '{}'::jsonb),
                                         '{selection_submission}', $7::jsonb, true),
                   owner_token=$9, lease_expires_at=clock_timestamp()+make_interval(secs => $10),
                   updated_at=now()
              FROM ai_experience_session s
             WHERE r.user_id=$1 AND r.session_id=$2 AND r.request_id=$3
               AND r.request_hash=$4 AND r.base_activity_version=$5
               AND r.status='running' AND NOT r.cancel_requested AND r.owner_token=$6
               AND s.user_id=r.user_id AND s.session_id=r.session_id AND s.block_id=$8
               AND r.input_meta->'selection_offers'->>$12::text = $13::text
               AND r.input_meta->>'active_selection_id' = $12::text
               AND ((NOT COALESCE(r.input_meta, '{}'::jsonb) ? 'selection_submission'
                     AND $11::timestamptz > clock_timestamp())
                    OR (r.input_meta->'selection_submission'=$7::jsonb
                        AND r.lease_expires_at <= clock_timestamp()))
            RETURNING r.*
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
            request_hash,
            activity_version,
            _require_token(expected_owner),
            marker,
            int(activity_id),
            uuid.uuid4(),
            self._lease_seconds,
            selection_expires_at,
            str(selection_id),
            selection_fingerprint,
        )
        return RequestRow.from_record(record) if record else None

    async def renew_request_lease(
        self, user_id: str, request_id: str, owner_token: str
    ) -> tuple[bool, bool]:
        """lease를 연장하고, 그 김에 작업 중지 요청 여부도 함께 확인한다.

        **`owner_token` 은 필수다.** 행이 `running` 인 것과 내가 그 running 의
        주인인 것은 다르다 — 만료 정리 뒤 다른 worker 가 재시도로 가져갔다면
        행은 `running` 이지만 내 것이 아니다.

        `cancel_requested`(프론트 요청, 2026-09-20)를 같은 조회에 얹는 이유는
        별도 폴링 없이 이미 도는 lease 갱신 주기에 얹기 위해서다 — 취소는 그만큼
        (최대 `LEASE_RENEW_INTERVAL_SECONDS`) 늦게 반영된다.

        Returns:
            tuple[bool, bool]: `(renewed, cancel_requested)`. `renewed`가
                `False`면 호출자는 실행을 중단해야 한다(lease 상실).

        Raises:
            ValueError: `owner_token` 이 비어 있음
        """
        token = _require_token(owner_token)
        record = await self._pool.fetchrow(
            """
            UPDATE ai_experience_request
               SET lease_expires_at = clock_timestamp() + make_interval(secs => $3),
                   updated_at = now()
             WHERE user_id = $1 AND request_id = $2 AND status = 'running'
               AND owner_token = $4::uuid
               AND lease_expires_at > clock_timestamp()
         RETURNING cancel_requested
            """,
            int(user_id),
            uuid.UUID(request_id),
            self._lease_seconds,
            token,
        )
        if record is None:
            return False, False
        return True, bool(record["cancel_requested"])

    async def set_base_versions(
        self,
        user_id: str,
        request_id: str,
        *,
        owner_token: str,
        map_version: int,
        activity_version: int,
    ) -> bool:
        """현재 실행자가 읽은 두 기준 버전을 저장하며 직접 버전을 증가시키지 않는다."""
        if map_version < 0 or activity_version < 1:
            raise ValueError("전체 맵 버전은 0 이상, 활동 버전은 1 이상이어야 합니다.")
        result = await self._pool.execute(
            """
            UPDATE ai_experience_request
               SET base_map_version=$3, base_activity_version=$4, updated_at=now()
             WHERE user_id=$1 AND request_id=$2 AND status='running'
               AND owner_token=$5 AND lease_expires_at > clock_timestamp()
               AND NOT cancel_requested
            """,
            int(user_id),
            uuid.UUID(request_id),
            map_version,
            activity_version,
            _require_token(owner_token),
        )
        return result.endswith(" 1")

    async def request_cancellation(self, user_id: str, request_id: str) -> bool:
        """진행 중인 요청에 중지를 요청한다 (프론트 요청, 2026-09-20).

        실행 중인 worker가 알아채 스스로 멈추므로 여기서는 플래그만 세운다.
        `owner_token`을 요구하지 않는다 — 이 API는 실행권을 바꾸지 않고, 세션
        소유자(`user_id`)라면 누구나 자신의 진행 중인 요청을 멈출 수 있어야
        한다.

        Returns:
            bool: 실행 중인 요청에 실제로 세웠으면 `True`. 이미 끝났거나
                없는 요청이면 `False`.
        """
        result = await self._pool.execute(
            """
            UPDATE ai_experience_request
               SET cancel_requested = true,
                   updated_at = now()
             WHERE user_id = $1 AND request_id = $2 AND status = 'running'
            """,
            int(user_id),
            uuid.UUID(request_id),
        )
        return result.endswith(" 1")

    async def mark_request_completed(
        self,
        user_id: str,
        request_id: str,
        *,
        result: dict[str, Any] | None = None,
        suggestion: dict[str, Any] | None = None,
        committed_version: int | None = None,
        committed_activity_version: int | None = None,
        fallback_message: str | None = None,
        owner_token: str,
        allow_cancelled_commit: bool = False,
    ) -> RequestRow | None:
        """요청을 완료로 저장한다. lease를 비워 정리 대상에서 제외한다.

        **실행권을 가진 worker 만 쓸 수 있다.** `owner_token` 이 맞지 않으면
        `None` 을 돌려주고 아무것도 바꾸지 않는다. lease 를 잃은 worker 가 뒤늦게
        끝나서 다른 worker 의 결과를 덮는 것을 막는다.

        `fallback_message`는 result·suggestion이 모두 없는 fallback 완료 요청의
        안내 문구다. 이걸 안 남기면 재연결·멱등 재생 시 fallback 안내가 사라지고
        `processing_started → processing_complete`만 남는다.

        Raises:
            ValueError: `owner_token` 이 비어 있음
        """
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_request
               SET status = 'completed',
                   result = COALESCE($3::jsonb, result),
                   suggestion = COALESCE($4::jsonb, suggestion),
                   committed_version = COALESCE($5, committed_version),
                   committed_activity_version = COALESCE($8, committed_activity_version),
                   fallback_message = COALESCE($7, fallback_message),
                   retryable = false,
                   lease_expires_at = NULL,
                   owner_token = NULL,
                   updated_at = now()
             WHERE user_id = $1 AND request_id = $2
               AND status = 'running'
               AND owner_token = $6::uuid
               AND lease_expires_at > clock_timestamp()
               AND (NOT cancel_requested OR ($9::boolean AND $3::jsonb IS NOT NULL))
         RETURNING {REQUEST_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(request_id),
            json.dumps(result, ensure_ascii=False) if result is not None else None,
            json.dumps(suggestion, ensure_ascii=False) if suggestion is not None else None,
            committed_version,
            _require_token(owner_token),
            fallback_message,
            committed_activity_version,
            allow_cancelled_commit,
        )
        if record is None:
            logger.warning("완료 처리를 건너뜁니다 — 실행권이 없습니다 (request_id=%s)", request_id)
            return None
        return RequestRow.from_record(record)

    async def mark_request_failed(
        self,
        user_id: str,
        request_id: str,
        *,
        error: dict[str, Any],
        failed_node: str | None = None,
        retryable: bool = False,
        owner_token: str,
        allow_expired_lease: bool = False,
    ) -> RequestRow | None:
        """요청을 실패로 저장한다.

        재시도 허용 여부는 호출자가 정한다(`retry_policy`). 허용하면 재시도 기한
        (`RETRY_WINDOW`, 24시간)을 함께 남긴다.

        완료 처리와 같은 소유권 규칙을 따른다. `owner_token` 이 맞지 않으면
        `None` 을 돌려주고 아무것도 바꾸지 않는다.

        Raises:
            ValueError: `owner_token` 이 비어 있음
        """
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_request
               SET status = 'failed',
                   error = $3::jsonb,
                   failed_node = $4,
                   retryable = $5,
                   retry_expires_at = CASE WHEN $5
                       THEN clock_timestamp() + make_interval(secs => $8) END,
                   lease_expires_at = NULL,
                   owner_token = NULL,
                   updated_at = now()
             WHERE user_id = $1 AND request_id = $2
               AND status = 'running'
               AND owner_token = $6::uuid
               AND ($7::boolean OR lease_expires_at > clock_timestamp())
         RETURNING {REQUEST_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(request_id),
            json.dumps(error, ensure_ascii=False),
            failed_node,
            retryable,
            _require_token(owner_token),
            allow_expired_lease,
            RETRY_WINDOW.total_seconds(),
        )
        if record is None:
            logger.warning("실패 처리를 건너뜁니다 — 실행권이 없습니다 (request_id=%s)", request_id)
            return None
        return RequestRow.from_record(record)

    async def reopen_for_retry(
        self, user_id: str, session_id: str, request_id: str
    ) -> RequestRow | None:
        """재시도할 수 있는 실패 요청을 다시 실행 중으로 확보한다. 못 하면 None.

        조건: 재시도 가능 실패, 기한 안, 세션의 마지막 요청, 세션에 실행 중 요청 없음.
        기준 버전은 남겨 저장 결과 확인에 쓰고, 이전 실행의 오류·결과·파일 실패·선택 기록은 지운다.
        """
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_request r
               SET status = 'running',
                   error = NULL,
                   failed_node = NULL,
                   result = NULL,
                   retryable = false,
                   retry_expires_at = NULL,
                   cancel_requested = false,
                   lease_expires_at = clock_timestamp() + make_interval(secs => $4),
                   owner_token = $5,
                   input_meta = (COALESCE(input_meta, '{{}}'::jsonb)
                                 - 'failed_attachment_ids' - 'selection_result'
                                 - 'selection_offers' - 'selection_submission'
                                 - 'active_selection_id')
                                || jsonb_build_object(
                                    'retry_count',
                                    COALESCE((input_meta->>'retry_count')::int, 0) + 1),
                   updated_at = now()
             WHERE r.user_id = $1 AND r.session_id = $2 AND r.request_id = $3
               AND r.status = 'failed' AND r.retryable
               AND r.retry_expires_at > clock_timestamp()
               AND NOT EXISTS (
                   SELECT 1 FROM ai_experience_request o
                    WHERE o.user_id = r.user_id AND o.session_id = r.session_id
                      AND o.request_id <> r.request_id
                      AND (o.created_at > r.created_at OR o.status = 'running'))
         RETURNING {REQUEST_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
            self._lease_seconds,
            uuid.uuid4(),
        )
        return RequestRow.from_record(record) if record else None


class LeaseRenewer:
    """실행 중인 요청의 lease를 주기적으로 갱신한다.

    갱신에 실패하면 **그 요청은 더 이상 우리 것이 아니다.** 다른 worker가
    가져갔거나 만료 정리에 걸린 것이므로 실행을 중단해야 한다. `lost`가 그
    신호이며, 호출자가 이를 보고 작업을 취소한다 (9절 4번).
    """

    def __init__(
        self,
        repository: RequestRepository,
        user_id: str,
        request_id: str,
        *,
        owner_token: str,
        interval_seconds: float = LEASE_RENEW_INTERVAL_SECONDS,
    ) -> None:
        self._repository = repository
        self._user_id = user_id
        self._request_id = request_id
        self._owner_token = owner_token
        self._interval = interval_seconds
        self._task: asyncio.Task | None = None
        self.lost = asyncio.Event()
        self.cancelled = asyncio.Event()
        """사용자가 작업 중지를 요청했다 (프론트 요청, 2026-09-20). `lost`와
        달리 우리는 여전히 실행권을 갖고 있다 — 호출자의 취소·종료 정책에
        따라 정리한다."""

    async def __aenter__(self) -> "LeaseRenewer":
        self._task = asyncio.create_task(self._loop())
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        if self._task is not None:
            self._task.cancel()
            # 자식 취소만 결과로 받고 부모 취소는 gather가 그대로 전파한다.
            (result,) = await asyncio.gather(self._task, return_exceptions=True)
            if isinstance(result, BaseException) and not isinstance(result, asyncio.CancelledError):
                raise result

    async def _loop(self) -> None:
        while True:
            await asyncio.sleep(self._interval)
            try:
                renewed, cancel_requested = await self._repository.renew_request_lease(
                    self._user_id, self._request_id, self._owner_token
                )
            except Exception:
                logger.exception("lease 갱신 실패 (request_id=%s)", self._request_id)
                self.lost.set()
                return
            if not renewed:
                logger.warning("lease 를 잃었습니다 (request_id=%s)", self._request_id)
                self.lost.set()
                return
            if cancel_requested:
                logger.info("사용자 요청으로 중지합니다 (request_id=%s)", self._request_id)
                self.cancelled.set()
                return
