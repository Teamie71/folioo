"""프로그램 설명: 현재 활동·하위 블록·버전의 읽기 일관성 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 격리된 맵 스키마에서 소유권·동시 편집 시점 검사 [FO-247] |
"""

import os
from collections.abc import AsyncIterator
from uuid import uuid4

import asyncpg
import pytest
import pytest_asyncio

from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.map.map_reader import ExperienceMapRepository


@pytest_asyncio.fixture
async def activity_pool(clean_db: asyncpg.Pool) -> AsyncIterator[asyncpg.Pool]:
    """메인 서버 소유 테이블을 실제 개발 DB 대신 일회용 테스트 스키마에만 만든다."""
    schema = "fo247_map_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=3,
        server_settings={"search_path": schema},
    )
    try:
        await pool.execute("""
            CREATE TABLE experience_map(user_id bigint PRIMARY KEY,map_version bigint);
            CREATE TABLE block_kind(kind text PRIMARY KEY,placeholder text,is_text_editable boolean,is_deletable boolean);
            CREATE TABLE block(id bigint PRIMARY KEY,user_id bigint,parent_id bigint,level int,kind text,position int,content text,placeholder text);
            CREATE TABLE experience_meta(block_id bigint PRIMARY KEY,block_kind text,activity_version bigint);
            INSERT INTO experience_map VALUES(85,42),(86,100);
            INSERT INTO block_kind VALUES('EXPERIENCE',NULL,true,false),('CONTENT',NULL,true,true);
            INSERT INTO block VALUES
                (200,85,1,2,'EXPERIENCE',0,'인턴',NULL),
                (201,85,1,2,'EXPERIENCE',1,'다른 활동',NULL),
                (300,85,200,3,'CONTENT',0,'주요성과',NULL),
                (400,85,300,4,'CONTENT',0,'기존 성과',NULL),
                (500,85,201,3,'CONTENT',0,'다른 활동의 내용',NULL),
                (600,86,200,3,'CONTENT',0,'다른 사용자의 내용',NULL);
            INSERT INTO experience_meta VALUES(200,'EXPERIENCE',7),(201,'EXPERIENCE',1);
        """)
        yield pool
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


@pytest.mark.asyncio
async def test_current_activity_snapshot_is_scoped_and_read_only(
    activity_pool: asyncpg.Pool,
) -> None:
    """활동 스냅샷은 소유 범위만 읽는다."""
    reader = ExperienceMapRepository(activity_pool)
    snapshot = await reader.get_activity_snapshot("85", "200")
    assert snapshot.activity.name == "인턴"
    assert snapshot.activity.activity_version == 7 and snapshot.activity.map_version == 42
    assert [row.block_id for row in snapshot.blocks] == ["200", "300", "400"]
    assert snapshot.blocks[-1].content == "기존 성과"
    for user, activity in (("86", "200"), ("85", "300"), ("85", "999")):
        with pytest.raises(SessionNotFoundError):
            await reader.get_current_activity(user, activity)


@pytest.mark.asyncio
async def test_content_and_versions_stay_consistent_during_concurrent_edit(
    activity_pool: asyncpg.Pool, monkeypatch: pytest.MonkeyPatch
) -> None:
    """동시 수정 중에도 활동 내용과 버전을 같은 스냅샷으로 읽는다."""
    reader = ExperienceMapRepository(activity_pool)
    original = reader._read_current_activity

    async def edit_between_reads(
        conn: asyncpg.Connection, user_id: str, activity_id: str
    ) -> CurrentActivity:
        """버전을 읽은 뒤 다른 연결에서 활동 내용을 수정한다."""
        assert await conn.fetchval("SHOW transaction_read_only") == "on"
        assert await conn.fetchval("SHOW transaction_isolation") == "repeatable read"
        activity = await original(conn, user_id, activity_id)
        async with activity_pool.acquire() as writer, writer.transaction():
            await writer.execute("UPDATE block SET content='새 성과' WHERE id=400")
            await writer.execute("UPDATE experience_meta SET activity_version=8 WHERE block_id=200")
            await writer.execute("UPDATE experience_map SET map_version=43 WHERE user_id=85")
        return activity

    monkeypatch.setattr(reader, "_read_current_activity", edit_between_reads)
    snapshot = await reader.get_activity_snapshot("85", "200")
    assert snapshot.activity.activity_version == 7 and snapshot.activity.map_version == 42
    assert snapshot.blocks[-1].content == "기존 성과"
    latest = await ExperienceMapRepository(activity_pool).get_current_activity("85", "200")
    assert latest.activity_version == 8 and latest.map_version == 43
