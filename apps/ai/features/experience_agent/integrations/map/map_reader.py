"""프로그램 설명: 읽기 전용 경험맵 DB 조회

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | 맵 조회 코드 이관 [FO-246] |
| 2026.12.17 | 최진혁 | 소유 활동·내용·두 버전의 읽기 전용 snapshot 조회 [FO-247] |
| 2026.12.15 | 최진혁 | 역할별 기록 저장소 분리 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-245: 옛 메모리 맵 조회 분기 및 요청 기록의 기본 30일 삭제 함수 제거 |

이관 출처: experience_map/repository.py. 원본 작성자·최초 작성일은 미확인이다.
세션·대화·요청 기록은 storage에서 관리하고, 이 모듈은 기존 맵 읽기만 담당한다.
기존 전체 맵 조회 계약을 유지하고 신규 실행에는 활동 단위 일관된 시점 조회를 사용한다.
"""

import asyncpg

from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.map.map_context import (
    CurrentActivitySnapshot,
    ExperienceMapSnapshot,
    MapBlockRow,
    build_map_snapshot,
)


class ExperienceMapRepository:
    """맵 원본을 읽는 저장소. AI 대화·요청 상태를 관리하지 않는다."""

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
