"""프로그램 설명: 과거 대화 검색·구간 읽기 전용 저장소

작성자: 최진혁
최초 작성일: 2026.12.19
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.19 | 최진혁 | 접근 가능한 활동의 사용자 원문 검색(단어별 일치 수·최신순), 같은 대화방 앞뒤 턴 읽기, 조회 기준점 [FO-251] |

## 역할

conversation_lookup이 쓰는 읽기 전용 조회를 모은다. 대화를 저장·수정하지 않는다.
대화방(ai_experience_session)은 현재 맵에 남아 있는 본인 활동(block EXPERIENCE)과 연결된 것만 본다.
삭제된 활동·다른 사용자의 대화는 없는 대화와 같게 다룬다.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

import asyncpg

from features.experience_agent.storage.models import MessageRow

ACTIVITY_KIND = "EXPERIENCE"
_ENDED = ("completed", "failed")
# 본인 맵에 남아 있는 활동과 연결된 대화방만 조회 대상으로 삼는다.
_SESSIONS = """
    SELECT s.session_id, s.block_id, b.content AS activity_name
      FROM ai_experience_session s
      JOIN block b ON b.id = s.block_id AND b.user_id = s.user_id AND b.kind = $2
     WHERE s.user_id = $1
"""
_COLUMNS = """
    m.id, m.request_id, m.user_message, m.ai_responses, m.attachments,
    m.status, m.can_revert, m.channel, m.created_at
"""


@dataclass(frozen=True)
class ConversationSession:
    session_id: UUID
    activity_id: str
    activity_name: str | None


class ConversationRepository:
    """사용자 원문 검색과 같은 대화방 구간 읽기. 맵 테이블은 소속 확인에만 쓴다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def sessions(
        self, user_id: int, activity_id: int | None = None
    ) -> dict[UUID, ConversationSession]:
        """접근 가능한 활동의 대화방. activity_id가 있으면 그 활동만 본다."""
        query = _SESSIONS + (" AND s.block_id = $3" if activity_id is not None else "")
        args: list[Any] = [user_id, ACTIVITY_KIND]
        if activity_id is not None:
            args.append(activity_id)
        rows = await self._pool.fetch(query, *args)
        return {
            row["session_id"]: ConversationSession(
                session_id=row["session_id"],
                activity_id=str(row["block_id"]),
                activity_name=row["activity_name"],
            )
            for row in rows
        }

    async def latest_message_id(self, user_id: int) -> int:
        """조회 기준점. 이 뒤에 생긴 대화는 같은 조회의 다음 페이지에 섞지 않는다."""
        value = await self._pool.fetchval(
            "SELECT COALESCE(MAX(id), 0) FROM ai_experience_message WHERE user_id=$1", user_id
        )
        return int(value)

    async def search(
        self,
        *,
        user_id: int,
        session_ids: list[UUID],
        patterns: list[str],
        exclude_request_id: UUID,
        anchor_id: int,
        after: tuple[int, int] | None,
        from_at: datetime | None,
        to_at: datetime | None,
        limit: int,
    ) -> list[tuple[UUID, MessageRow, int]]:
        """사용자 원문에서 맞는 검색어가 많은 발언부터, 같으면 최신 발언부터 찾는다.

        patterns는 단어별로 공백을 뺀 소문자 검색어를 LIKE 특수문자(기본 이스케이프 \\) 처리 후
        %로 감싼 값이다. 띄어쓰기·대소문자·전각 차이는 무시한다. after는 직전 페이지 마지막의
        (맞은 수, 메시지 ID)다.
        """
        if not session_ids:
            return []
        rows = await self._pool.fetch(
            f"""
            WITH scored AS (
                SELECT m.session_id, {_COLUMNS},
                       (SELECT count(*) FROM unnest($9::text[]) AS p(pattern)
                         WHERE regexp_replace(lower(normalize(m.user_message, NFKC)), '\\s+', '', 'g')
                               LIKE p.pattern)::int AS score
                  FROM ai_experience_message m
                 WHERE m.user_id = $1
                   AND m.session_id = ANY($2::uuid[])
                   AND m.request_id <> $3
                   AND m.status = ANY($4::text[])
                   AND m.id <= $5
                   AND ($7::timestamptz IS NULL OR m.created_at >= $7)
                   AND ($8::timestamptz IS NULL OR m.created_at < $8)
                   AND m.user_message IS NOT NULL
            )
            SELECT * FROM scored
             WHERE score > 0
               AND ($6::int IS NULL OR score < $6 OR (score = $6 AND id < $11))
             ORDER BY score DESC, id DESC
             LIMIT $10
            """,
            user_id,
            session_ids,
            exclude_request_id,
            list(_ENDED),
            anchor_id,
            after[0] if after else None,
            from_at,
            to_at,
            patterns,
            limit,
            after[1] if after else None,
        )
        return [(row["session_id"], MessageRow.from_record(row), row["score"]) for row in rows]

    async def find(
        self, *, user_id: int, message_id: int | None, request_id: UUID | None
    ) -> tuple[UUID, MessageRow] | None:
        """메시지 ID나 요청 ID로 본인 대화 한 행을 찾는다. 소속 활동 확인은 호출자가 한다."""
        row = await self._pool.fetchrow(
            f"""
            SELECT m.session_id, {_COLUMNS}
              FROM ai_experience_message m
             WHERE m.user_id = $1
               AND (($2::bigint IS NOT NULL AND m.id = $2)
                    OR ($3::uuid IS NOT NULL AND m.request_id = $3))
            """,
            user_id,
            message_id,
            request_id,
        )
        return (row["session_id"], MessageRow.from_record(row)) if row else None

    async def around(
        self,
        *,
        user_id: int,
        session_id: UUID,
        target_id: int,
        before: int,
        after: int,
        exclude_request_id: UUID,
        anchor_id: int,
    ) -> tuple[list[MessageRow], list[MessageRow]]:
        """같은 대화방에서 대상 앞뒤의 종료된 턴을 시간순으로 읽는다. 현재 요청은 뺀다."""

        async def side(op: str, order: str, count: int) -> list[MessageRow]:
            if count == 0:
                return []
            rows = await self._pool.fetch(
                f"""
                SELECT {_COLUMNS}
                  FROM ai_experience_message m
                 WHERE m.user_id = $1 AND m.session_id = $2
                   AND m.id {op} $3 AND m.id <= $4
                   AND m.request_id <> $5 AND m.status = ANY($6::text[])
                 ORDER BY m.id {order}
                 LIMIT $7
                """,
                user_id,
                session_id,
                target_id,
                anchor_id,
                exclude_request_id,
                list(_ENDED),
                count,
            )
            return [MessageRow.from_record(row) for row in rows]

        earlier = await side("<", "DESC", before)
        later = await side(">", "ASC", after)
        return list(reversed(earlier)), later
