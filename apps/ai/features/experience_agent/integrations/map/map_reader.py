"""프로그램 설명: 경험맵과 현재 활동을 DB에서 읽기

현재 활동의 내용과 버전은 같은 시점에 함께 읽는다. 맵을 바꾸지 않으며,
세션·대화·요청 기록은 storage에서 다룬다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.28

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.28 | 최진혁 | 계속 실행해도 되는지 한 번의 조회로 확인하는 기능 추가 [FO-280] |
"""

from dataclasses import dataclass
from typing import TYPE_CHECKING
from uuid import UUID

import asyncpg

from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    ExperienceMapSnapshot,
    MapBlockRow,
    build_map_snapshot,
)

if TYPE_CHECKING:
    from features.experience_agent.storage.requests import RequestRepository


@dataclass(frozen=True)
class ExecutionCheck:
    """실행을 계속해도 되는지 판단할 값. 세션·활동이 없으면 None이다."""

    session_activity_id: str | None
    renewed: bool
    cancelled: bool
    activity_version: int | None


class ExperienceMapRepository:
    """맵 원본을 읽는 저장소. 실행 확인 때 실행권을 연장하는 것 외에는 요청 상태를 바꾸지 않는다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def get_current_activity(self, user_id: str, activity_id: str) -> CurrentActivity:
        """한 SELECT에서 소유 활동·활동 버전·전체 맵 버전을 읽는다."""
        return await self._read_current_activity(self._pool, user_id, activity_id)

    @staticmethod
    async def _read_current_activity(
        connection: asyncpg.Pool | asyncpg.Connection, user_id: str, activity_id: str
    ) -> CurrentActivity:
        record = await connection.fetchrow(
            """
            SELECT b.id, b.content, meta.activity_version, m.map_version
              FROM block b
              JOIN experience_meta meta ON meta.block_id=b.id AND meta.block_kind=b.kind
              JOIN experience_map m ON m.user_id=b.user_id
             WHERE b.user_id=$1 AND b.id=$2 AND b.level=2 AND b.kind='EXPERIENCE'
            """,
            int(user_id),
            int(activity_id),
        )
        if record is None:
            raise SessionNotFoundError()
        return CurrentActivity(
            user_id=user_id,
            activity_id=str(record["id"]),
            name=record["content"] or "",
            activity_version=int(record["activity_version"]),
            map_version=int(record["map_version"]),
        )

    async def check_execution(
        self,
        requests: "RequestRepository",
        *,
        user_id: str,
        session_id: str,
        request_id: str,
        owner_token: UUID,
        activity_id: str,
    ) -> ExecutionCheck:
        """세션·실행권·중지 요청·활동 버전을 DB 왕복 한 번으로 확인하고 실행권을 연장한다."""
        record = await self._pool.fetchrow(
            """
            WITH renewed AS (
                UPDATE ai_experience_request
                   SET lease_expires_at = clock_timestamp() + make_interval(secs => $5),
                       updated_at = now()
                 WHERE user_id = $1::bigint AND request_id = $3 AND status = 'running'
                   AND owner_token = $4
                   AND lease_expires_at > clock_timestamp()
             RETURNING cancel_requested
            )
            SELECT (SELECT block_id FROM ai_experience_session
                     WHERE user_id = $1::bigint AND session_id = $2) AS session_activity_id,
                   (SELECT cancel_requested FROM renewed) AS cancel_requested,
                   EXISTS (SELECT 1 FROM renewed) AS renewed,
                   (SELECT meta.activity_version
                      FROM block b
                      JOIN experience_meta meta ON meta.block_id=b.id AND meta.block_kind=b.kind
                      JOIN experience_map m ON m.user_id=b.user_id
                     WHERE b.user_id=$1::bigint AND b.id=$6 AND b.level=2
                       AND b.kind='EXPERIENCE') AS activity_version
            """,
            int(user_id),
            UUID(session_id),
            UUID(request_id),
            owner_token,
            requests.lease_seconds,
            int(activity_id),
        )
        session_activity_id, version = record["session_activity_id"], record["activity_version"]
        return ExecutionCheck(
            session_activity_id=None if session_activity_id is None else str(session_activity_id),
            renewed=record["renewed"],
            cancelled=bool(record["cancel_requested"]),
            activity_version=None if version is None else int(version),
        )

    async def get_activity_snapshot(
        self, user_id: str, activity_id: str
    ) -> CurrentActivitySnapshot:
        """같은 읽기 전용 repeatable-read 트랜잭션에서 현재 활동의 내용·버전을 조회한다."""
        async with (
            self._pool.acquire() as conn,
            conn.transaction(isolation="repeatable_read", readonly=True),
        ):
            activity = await self._read_current_activity(conn, user_id, activity_id)
            records = await conn.fetch(
                """
                WITH RECURSIVE tree AS (
                    SELECT b.*, 0 AS depth, ARRAY[b.id] AS visited
                      FROM block b WHERE b.user_id=$1 AND b.id=$2 AND b.level=2
                    UNION ALL
                    SELECT child.*, parent.depth+1, parent.visited || child.id
                      FROM block child JOIN tree parent ON child.parent_id=parent.id
                     WHERE child.user_id=$1 AND parent.depth<3 AND NOT child.id=ANY(parent.visited)
                )
                SELECT b.id, b.parent_id, b.level, b.kind, b.position, b.content,
                       COALESCE(b.placeholder,k.placeholder) AS placeholder,
                       k.is_text_editable, k.is_deletable
                  FROM tree b JOIN block_kind k ON k.kind=b.kind
                 ORDER BY b.level,b.parent_id,b.position,b.id
                """,
                int(user_id),
                int(activity_id),
            )
            blocks = tuple(
                MapBlockRow(
                    block_id=str(row["id"]),
                    parent_id=str(row["parent_id"]) if row["parent_id"] is not None else None,
                    level=row["level"],
                    kind=row["kind"],
                    position=row["position"],
                    content=row["content"],
                    placeholder=row["placeholder"],
                    is_text_editable=row["is_text_editable"],
                    is_deletable=row["is_deletable"],
                )
                for row in records
            )
        return CurrentActivitySnapshot(activity=activity, blocks=blocks)

    async def get_map_snapshot(self, user_id: str) -> ExperienceMapSnapshot:
        """사용자의 최신 경험 맵을 읽어 LLM 안전 snapshot으로 만든다."""
        version = await self._pool.fetchval(
            "SELECT map_version FROM experience_map WHERE user_id = $1", int(user_id)
        )
        if version is None:
            from features.experience_agent.errors import MapNotInitializedError

            raise MapNotInitializedError()
        records = await self._pool.fetch(
            """
            SELECT b.id, b.parent_id, b.level, b.kind, b.position, b.content,
                   COALESCE(b.placeholder, k.placeholder) AS placeholder,
                   k.is_text_editable, k.is_deletable
              FROM block b JOIN block_kind k ON k.kind = b.kind
             WHERE b.user_id = $1
             ORDER BY b.level, b.parent_id, b.position, b.id
            """,
            int(user_id),
        )
        rows = [
            MapBlockRow(
                block_id=str(record["id"]),
                parent_id=str(record["parent_id"]) if record["parent_id"] else None,
                level=record["level"],
                kind=record["kind"],
                position=record["position"],
                content=record["content"],
                placeholder=record["placeholder"],
                is_text_editable=record["is_text_editable"],
                is_deletable=record["is_deletable"],
            )
            for record in records
        ]
        return build_map_snapshot(rows, map_version=int(version))
