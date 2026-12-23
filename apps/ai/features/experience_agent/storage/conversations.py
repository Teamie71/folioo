"""프로그램 설명: 지난 대화 검색과 앞뒤 읽기

conversation_lookup 도구가 쓰며 읽기만 한다. 지금 맵에 남아 있는 본인 활동의 대화만 보여 주고,
삭제된 활동이나 다른 사용자의 대화는 없는 것으로 다룬다.

작성자: 최진혁
최초 작성일: 2026.12.19
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 사용자가 한 말 전체 읽기 추가, 검색에서 되풀이한 같은 말은 하나로 묶고 남은 수를 함께 반환 [FO-256] |
| 2026.12.23 | 최진혁 | 파일만 올린 대화도 전체 조회에 포함 [FO-256] |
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

    async def messages(
        self,
        *,
        user_id: int,
        session_ids: list[UUID],
        exclude_request_id: UUID,
        anchor_id: int,
        from_at: datetime | None,
        to_at: datetime | None,
        limit: int,
    ) -> list[tuple[UUID, MessageRow]]:
        """사용자가 말하거나 파일을 첨부한 턴을 시간순으로 읽는다. AI 응답은 읽지 않는다."""
        if not session_ids:
            return []
        rows = await self._pool.fetch(
            """
            SELECT m.session_id, m.id, m.request_id, m.user_message, '[]'::jsonb AS ai_responses,
                   m.attachments, m.status, m.can_revert, m.channel, m.created_at
              FROM ai_experience_message m
             WHERE m.user_id = $1
               AND m.session_id = ANY($2::uuid[])
               AND m.request_id <> $3
               AND m.status = ANY($4::text[])
               AND m.id <= $5
               AND ($6::timestamptz IS NULL OR m.created_at >= $6)
               AND ($7::timestamptz IS NULL OR m.created_at < $7)
               AND (m.user_message IS NOT NULL OR m.attachments <> '[]'::jsonb)
             ORDER BY m.id
             LIMIT $8
            """,
            user_id,
            session_ids,
            exclude_request_id,
            list(_ENDED),
            anchor_id,
            from_at,
            to_at,
            limit,
        )
        return [(row["session_id"], MessageRow.from_record(row)) for row in rows]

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
    ) -> tuple[list[tuple[UUID, MessageRow, int]], int]:
        """맞는 검색어가 많은 발언부터, 같으면 최신 발언부터 찾고 남은 전체 수도 돌려준다.

        같은 활동에서 되풀이한 같은 말은 하나만 남긴다(첨부가 있으면 파일이 다를 수 있어 그대로 둔다).

        파일만 올린 턴은 단어 검색에서는 맞는 말이 없어 빠지고, 전체 조회("%")에서만 나온다.

        patterns는 단어별로 공백을 뺀 소문자 검색어를 LIKE 특수문자(기본 이스케이프 \\) 처리 후
        %로 감싼 값이다. 띄어쓰기·대소문자·전각 차이는 무시한다. after는 직전 페이지 마지막의
        (맞은 수, 메시지 ID)다.
        """
        if not session_ids:
            return [], 0
        rows = await self._pool.fetch(
            f"""
            WITH scored AS (
                SELECT m.session_id, {_COLUMNS},
                       (SELECT count(*) FROM unnest($9::text[]) AS p(pattern)
                         WHERE regexp_replace(lower(normalize(COALESCE(m.user_message, ''), NFKC)), '\\s+', '', 'g')
                               LIKE p.pattern)::int AS score,
                       row_number() OVER (
                           PARTITION BY m.session_id, m.status,
                               regexp_replace(normalize(m.user_message, NFKC), '\\s+', '', 'g'),
                               CASE WHEN m.attachments = '[]'::jsonb THEN 0 ELSE m.id END
                           ORDER BY m.id DESC) AS nth
                  FROM ai_experience_message m
                 WHERE m.user_id = $1
                   AND m.session_id = ANY($2::uuid[])
                   AND m.request_id <> $3
                   AND m.status = ANY($4::text[])
                   AND m.id <= $5
                   AND ($7::timestamptz IS NULL OR m.created_at >= $7)
                   AND ($8::timestamptz IS NULL OR m.created_at < $8)
                   AND (m.user_message IS NOT NULL OR m.attachments <> '[]'::jsonb)
            )
            SELECT *, count(*) OVER () AS total FROM scored
             WHERE score > 0 AND nth = 1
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
        found = [(row["session_id"], MessageRow.from_record(row), row["score"]) for row in rows]
        return found, rows[0]["total"] if rows else 0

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
