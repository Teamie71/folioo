"""프로그램 설명: 저장소 테스트가 함께 쓰는 DB 연결 준비(fixture)

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 테스트에서 실제 AI 호출 차단 [FO-256] |
"""

import os
from contextlib import asynccontextmanager
from uuid import uuid4

import pytest
import pytest_asyncio
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool

from features.experience_agent.storage import ExperienceRepository


@pytest.fixture
def repo(clean_db):
    """운영 DB와 분리된 공통 풀을 세 저장소에 주입한다."""
    return ExperienceRepository(clean_db, lease_seconds=300)


@pytest_asyncio.fixture
async def open_saver(clean_db):
    """명시한 테스트 DB의 일회용 스키마에서만 라이브러리 DDL을 실행한다."""
    schema = "fo247_checkpoint_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')

    @asynccontextmanager
    async def connect():
        async with AsyncConnectionPool(
            conninfo=os.environ["EXPMAP_TEST_DATABASE_URL"],
            min_size=1,
            max_size=3,
            kwargs={
                "autocommit": True,
                "prepare_threshold": 0,
                "options": f"-c search_path={schema}",
            },
        ) as pool:
            yield pool, AsyncPostgresSaver(pool)

    try:
        async with connect() as (_, saver):
            await saver.setup()
        yield connect
    finally:
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


@pytest.fixture(autouse=True)
def block_real_model_calls(monkeypatch):
    """대역을 빠뜨린 테스트가 실제 AI를 불러 비용을 쓰지 않도록 키와 주소를 막는다."""
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-only")
    monkeypatch.setenv("OPENROUTER_BASE_URL", "http://127.0.0.1:9/v1")
