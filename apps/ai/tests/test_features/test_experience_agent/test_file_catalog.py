"""프로그램 설명: 활동 첨부 검색·읽기 권한 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 활동 소유·파일 상태·원본 버전·순서 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 파일 ID로 최근 첨부 요청 찾기·범위 검증 [FO-248] |
"""

import os
from uuid import uuid4

import asyncpg
import pytest
import pytest_asyncio

from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.files.catalog import (
    ActivityFileRepository,
    FileAccessError,
)


@pytest_asyncio.fixture
async def catalog(clean_db, user_id):
    schema = "file_catalog_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=3,
        server_settings={"search_path": f"{schema},public"},
    )
    uid = int(user_id)
    try:
        await pool.execute("""CREATE TABLE block(id bigint PRIMARY KEY,user_id int,kind text,level int);
            CREATE TABLE attachment(id uuid PRIMARY KEY,user_id int,filename text,content_type text,
              size_bytes int,status text,generation bigint,expires_at timestamptz);
            CREATE TABLE experience_request_attachment(user_id int,request_id uuid,attachment_id uuid,
              block_id bigint,position int,created_at timestamptz);
            """)
        await pool.execute(
            "INSERT INTO block VALUES(200,$1,'EXPERIENCE',2),(201,$1,'EXPERIENCE',2),(202,$2,'EXPERIENCE',2)",
            uid,
            uid + 1,
        )
        yield ActivityFileRepository(pool), pool, uid
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


async def add(
    pool,
    uid,
    *,
    status="READY",
    filename="보고서.md",
    block=200,
    generation=123,
    position=0,
    request=None,
    owner=None,
    expired=False,
):
    aid, rid = uuid4(), request or uuid4()
    await pool.execute(
        """INSERT INTO attachment VALUES($1,$2,$3,'text/markdown',5,$4,$5,
        CASE WHEN $6 THEN now()-interval '1 day' ELSE NULL END)""",
        aid,
        uid if owner is None else owner,
        filename,
        status,
        generation,
        expired,
    )
    await pool.execute(
        """INSERT INTO experience_request_attachment VALUES($1,$2,$3,$4,$5,now())""",
        uid,
        rid,
        aid,
        block,
        position,
    )
    return aid, rid


@pytest.mark.asyncio
async def test_search_order_pagination_and_literal_search(catalog):
    repo, pool, uid = catalog
    rid = uuid4()
    first, _ = await add(pool, uid, filename="100% 계획.md", position=0, request=rid)
    second, _ = await add(pool, uid, filename="보고서.md", position=1, request=rid)
    # 같은 요청의 연결 시각이 달라도 첨부 순서를 보존한다.
    await pool.execute(
        "UPDATE experience_request_attachment SET created_at=now()+interval '1 second' WHERE attachment_id=$1",
        second,
    )
    page = await repo.search_activity_files(user_id=uid, activity_id=200, limit=1)
    assert (
        page.files[0].attachment_id == first
        and page.files[0].request_id == rid
        and page.next_offset == 1
    )
    page2 = await repo.search_activity_files(user_id=uid, activity_id=200, limit=1, offset=1)
    assert page2.files[0].attachment_id == second and page2.next_offset is None
    matching = await repo.search_activity_files(user_id=uid, activity_id=200, query="%")
    assert [f.attachment_id for f in matching.files] == [first]
    file = await repo.get_readable_file(
        user_id=uid, activity_id=200, attachment_id=first, request_id=rid
    )
    assert file.source_version == "gcs:123" and file.position == 0


@pytest.mark.asyncio
async def test_scope_and_deleted_activity_prevent_reading(catalog):
    repo, pool, uid = catalog
    aid, rid = await add(pool, uid)
    for values in [
        dict(user_id=uid + 1, activity_id=200, attachment_id=aid, request_id=rid),
        dict(user_id=uid, activity_id=201, attachment_id=aid, request_id=rid),
        dict(user_id=uid, activity_id=200, attachment_id=aid, request_id=uuid4()),
    ]:
        with pytest.raises(FileAccessError, match="file_not_found"):
            await repo.get_readable_file(**values)
    foreign, _ = await add(pool, uid, owner=uid + 1)
    result = await repo.search_activity_files(user_id=uid, activity_id=200)
    assert foreign not in [f.attachment_id for f in result.files]
    with pytest.raises(SessionNotFoundError):
        await repo.search_activity_files(user_id=uid, activity_id=202)
    await pool.execute("DELETE FROM block WHERE id=200")
    with pytest.raises(FileAccessError, match="file_not_found"):
        await repo.get_readable_file(
            user_id=uid, activity_id=200, attachment_id=aid, request_id=rid
        )


@pytest.mark.parametrize(
    "status,generation,expired,code",
    [
        ("PENDING", None, False, "file_not_ready"),
        ("READY", None, False, "file_not_ready"),
        ("DELETE_PENDING", 123, False, "file_deleted"),
        ("DELETED", 123, False, "file_deleted"),
    ],
)
@pytest.mark.asyncio
async def test_unreadable_state_is_rejected(catalog, status, generation, expired, code):
    repo, pool, uid = catalog
    aid, rid = await add(pool, uid, status=status, generation=generation, expired=expired)
    with pytest.raises(FileAccessError, match=code):
        await repo.get_readable_file(
            user_id=uid, activity_id=200, attachment_id=aid, request_id=rid
        )


@pytest.mark.asyncio
async def test_ready_with_expired_retention_still_requires_backend_resolve(catalog):
    repo, pool, uid = catalog
    aid, rid = await add(pool, uid, expired=True)
    result = await repo.get_readable_file(
        user_id=uid, activity_id=200, attachment_id=aid, request_id=rid
    )
    assert result.readable and result.expires_at is not None


@pytest.mark.asyncio
async def test_latest_request_id_uses_most_recent_link_in_scope(catalog):
    repo, pool, uid = catalog
    aid, old = await add(pool, uid)
    new = uuid4()
    await pool.execute(
        "INSERT INTO experience_request_attachment VALUES($1,$2,$3,200,0,now()+interval '1 minute')",
        uid,
        new,
        aid,
    )
    assert await repo.latest_request_id(user_id=uid, activity_id=200, attachment_id=aid) == new
    for values in [
        dict(user_id=uid + 1, activity_id=200, attachment_id=aid),
        dict(user_id=uid, activity_id=201, attachment_id=aid),
        dict(user_id=uid, activity_id=200, attachment_id=uuid4()),
    ]:
        with pytest.raises(FileAccessError, match="file_not_found"):
            await repo.latest_request_id(**values)
    assert old != new
