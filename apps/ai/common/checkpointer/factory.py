"""프로그램 설명: 스키마를 변경하지 않는 PostgreSQL checkpointer 연결

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.28

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 자동 DDL을 읽기 전용 스키마 검사로 전환 [FO-247] |
| 2026.12.28 | 최진혁 | 한동안 쉰 연결만 생존을 확인해 중간 저장 시간 단축 [FO-280] |
"""

import os
import time
from contextlib import asynccontextmanager
from weakref import WeakKeyDictionary

from dotenv import load_dotenv
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg import AsyncConnection
from psycopg.errors import UndefinedColumn, UndefinedTable
from psycopg_pool import AsyncConnectionPool

load_dotenv()

# 체크아웃 시 연결 생존을 능동 검증하는 함수 (mock 패치와 분리하기 위해 미리 캡처)
_CHECK_CONNECTION = AsyncConnectionPool.check_connection

# 확인에도 DB 왕복이 들어, 마지막으로 꺼낸 지 이 시간이 지난 연결만 다시 확인한다.
CHECK_AFTER_SECONDS = 30.0

# 모듈 레벨 싱글톤
_checkpointer: AsyncPostgresSaver | None = None
_SCHEMA_VERSIONS = list(range(len(AsyncPostgresSaver.MIGRATIONS)))


class IdleConnectionCheck:
    """처음 꺼내거나 한동안 쉰 연결만 확인한다. 끊겼으면 오류를 내 풀이 새로 연결하게 한다."""

    def __init__(self) -> None:
        self._last_used: WeakKeyDictionary[AsyncConnection, float] = WeakKeyDictionary()

    async def __call__(self, conn: AsyncConnection) -> None:
        last_used = self._last_used.get(conn)
        if conn.closed or last_used is None or time.monotonic() - last_used >= CHECK_AFTER_SECONDS:
            await _CHECK_CONNECTION(conn)
        self._last_used[conn] = time.monotonic()


async def _validate_schema(pool: AsyncConnectionPool) -> None:
    """이미 준비된 라이브러리 테이블·이력만 확인하고 누락 시 시작을 중단한다."""
    try:
        async with pool.connection() as conn:
            result = await conn.execute("SELECT v FROM checkpoint_migrations ORDER BY v")
            versions = [row[0] for row in await result.fetchall()]
            if versions != _SCHEMA_VERSIONS:
                raise RuntimeError(
                    "checkpoint 스키마 버전이 다릅니다. 사용자가 DB 준비를 확인해야 합니다."
                )
            await conn.execute(
                "SELECT thread_id, checkpoint_ns, checkpoint_id, parent_checkpoint_id, "
                "type, checkpoint, metadata FROM checkpoints LIMIT 0"
            )
            await conn.execute(
                "SELECT thread_id, checkpoint_ns, channel, version, type, blob "
                "FROM checkpoint_blobs LIMIT 0"
            )
            await conn.execute(
                "SELECT thread_id, checkpoint_ns, checkpoint_id, task_id, idx, channel, "
                "type, blob, task_path FROM checkpoint_writes LIMIT 0"
            )
    except (UndefinedTable, UndefinedColumn):
        raise RuntimeError(
            "checkpoint 테이블이 준비되지 않았습니다. 사용자가 스키마를 먼저 적용해야 합니다."
        ) from None


@asynccontextmanager
async def setup_checkpointer():
    """
    비동기 Checkpointer 생성 및 정리를 위한 async context manager

    애플리케이션 시작 시 호출하여 checkpointer를 초기화하고,
    종료 시 자동으로 정리합니다.
    """
    global _checkpointer

    # DATABASE_URL fallback을 두지 않는다. fallback이 있으면 CHECKPOINT_DATABASE_URL 누락 시
    # 경험 맵 DB에 LangGraph checkpoint 테이블이 생성된다.
    db_url = os.getenv("CHECKPOINT_DATABASE_URL", "").strip()
    if not db_url:
        raise ValueError("CHECKPOINT_DATABASE_URL 환경변수가 설정되지 않았습니다.")

    async with AsyncConnectionPool(
        conninfo=db_url,
        # checkpointer는 한 번에 연결 하나만 쓴다. 여러 개를 돌려 쓰면 연결마다 확인하게 된다.
        min_size=1,
        max_size=20,
        max_idle=240,
        check=IdleConnectionCheck(),
        kwargs={"autocommit": True, "prepare_threshold": 0},
    ) as pool:
        await _validate_schema(pool)
        checkpointer = AsyncPostgresSaver(pool)
        _checkpointer = checkpointer
        try:
            yield checkpointer
        finally:
            _checkpointer = None


def get_checkpointer() -> AsyncPostgresSaver:
    """
    비동기 PostgreSQL 기반 Checkpointer 반환 (싱글톤)

    Returns:
        AsyncPostgresSaver: Checkpointer 인스턴스

    주의: setup_checkpointer()가 애플리케이션 시작 시 호출되어야 합니다.
    """

    if _checkpointer is None:
        raise RuntimeError(
            "Checkpointer가 초기화되지 않았습니다. "
            "애플리케이션 시작 시 setup_checkpointer()를 호출하세요."
        )

    return _checkpointer


def reset_checkpointer() -> None:
    """
    Checkpointer 싱글톤 초기화 (테스트용)
    """
    global _checkpointer
    _checkpointer = None
