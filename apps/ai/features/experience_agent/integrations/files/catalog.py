"""프로그램 설명: 활동 첨부파일 조회와 접근 범위 확인

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 활동 첨부 검색·소유권·파일 상태 확인 [FO-248] |
| 2026.12.18 | 최진혁 | 파일 ID로 활동 내 최근 첨부 요청 찾기·integrations/files 패키지로 이동 [FO-248] |
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

import asyncpg

from features.experience_agent.errors import SessionNotFoundError


class FileAccessError(Exception):
    """소유·활동 연결이 없거나 파일을 읽을 수 없는 상태."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


@dataclass(frozen=True)
class ActivityFile:
    attachment_id: UUID
    request_id: UUID
    activity_id: int
    filename: str | None
    content_type: str
    size_bytes: int
    position: int
    attached_at: datetime
    status: str
    generation: int | None
    expires_at: datetime | None
    readable: bool

    @property
    def source_version(self) -> str | None:
        """원본 버전은 GCS generation이며 임시 다운로드 URL을 사용하지 않는다."""
        return f"gcs:{self.generation}" if self.generation is not None else None


@dataclass(frozen=True)
class ActivityFilePage:
    files: tuple[ActivityFile, ...]
    next_offset: int | None


_SELECT = """SELECT a.id AS attachment_id,l.request_id,l.block_id AS activity_id,
       a.filename,a.content_type,a.size_bytes,l.position,l.created_at AS attached_at,
       a.status,a.generation,a.expires_at,
       (a.status='READY' AND a.generation IS NOT NULL) AS readable
  FROM experience_request_attachment l
  JOIN block b ON b.id=l.block_id AND b.user_id=l.user_id
               AND b.kind='EXPERIENCE' AND b.level=2
  JOIN attachment a ON a.id=l.attachment_id AND a.user_id=l.user_id
"""


class ActivityFileRepository:
    """백엔드 소유 첨부·연결·활동 테이블을 읽기 전용으로 조회한다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def search_activity_files(
        self,
        *,
        user_id: int,
        activity_id: int,
        query: str | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> ActivityFilePage:
        """활동 내 첨부 이력을 최신 요청부터, 같은 요청은 첨부 순서로 조회한다."""
        if not 1 <= limit <= 50 or offset < 0:
            raise ValueError("조회 범위가 올바르지 않습니다.")
        async with (
            self._pool.acquire() as conn,
            conn.transaction(isolation="repeatable_read", readonly=True),
        ):
            allowed = await conn.fetchval(
                "SELECT 1 FROM block WHERE id=$1 AND user_id=$2 AND kind='EXPERIENCE' AND level=2",
                activity_id,
                user_id,
            )
            if not allowed:
                raise SessionNotFoundError()
            rows = await conn.fetch(
                _SELECT
                + """ WHERE l.user_id=$1 AND l.block_id=$2
                  AND ($3::text IS NULL OR strpos(lower(coalesce(a.filename,'')),lower($3))>0)
                  ORDER BY max(l.created_at) OVER (PARTITION BY l.user_id,l.request_id) DESC,
                           l.request_id DESC,l.position ASC,a.id ASC
                  LIMIT $4 OFFSET $5""",
                user_id,
                activity_id,
                query.strip() if query and query.strip() else None,
                limit + 1,
                offset,
            )
        return ActivityFilePage(
            files=tuple(ActivityFile(**dict(row)) for row in rows[:limit]),
            next_offset=offset + limit if len(rows) > limit else None,
        )

    async def latest_request_id(
        self, *, user_id: int, activity_id: int, attachment_id: UUID
    ) -> UUID:
        """에이전트는 파일 ID만 알므로 이 활동에서 가장 최근에 첨부한 요청을 찾는다."""
        request_id = await self._pool.fetchval(
            """SELECT l.request_id FROM experience_request_attachment l
                 JOIN block b ON b.id=l.block_id AND b.user_id=l.user_id
                              AND b.kind='EXPERIENCE' AND b.level=2
                WHERE l.user_id=$1 AND l.block_id=$2 AND l.attachment_id=$3
                ORDER BY l.created_at DESC,l.request_id DESC LIMIT 1""",
            user_id,
            activity_id,
            attachment_id,
        )
        if request_id is None:
            raise FileAccessError("file_not_found")
        return request_id

    async def get_readable_file(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
    ) -> ActivityFile:
        """현재 소속·상태만 확인한다. 이후 resolve와 사용 직전 재확인이 필요하다."""
        row = await self._pool.fetchrow(
            _SELECT
            + """ WHERE l.user_id=$1 AND l.block_id=$2 AND l.attachment_id=$3
                          AND l.request_id=$4""",
            user_id,
            activity_id,
            attachment_id,
            request_id,
        )
        if row is None:
            raise FileAccessError("file_not_found")
        item = ActivityFile(**dict(row))
        if item.status in ("DELETE_PENDING", "DELETED"):
            raise FileAccessError("file_deleted")
        if not item.readable:
            raise FileAccessError("file_not_ready")
        return item
