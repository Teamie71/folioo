"""프로그램 설명: 실행을 계속해도 되는지 한 번의 조회로 확인하는 기능 검증

작성자: 최진혁
최초 작성일: 2026.12.28
"""

import os
from uuid import UUID, uuid4

import asyncpg
import pytest
import pytest_asyncio

from features.experience_agent.integrations.map.map_reader import (
    ExecutionCheck,
    ExperienceMapRepository,
)
from features.experience_agent.storage.turns import TurnInput


@pytest_asyncio.fixture
async def check(clean_db, repo, user_id):
    """요청 하나를 시작하고, 값을 바꿔 가며 확인하는 함수를 준다. 맵 표는 일회용 스키마에만 만든다."""
    schema = "fo280_map_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=2,
        server_settings={"search_path": f"{schema},public"},
    )
    try:
        await pool.execute(f"""
            CREATE TABLE "{schema}".experience_map(user_id int PRIMARY KEY,map_version bigint);
            CREATE TABLE "{schema}".block(id bigint PRIMARY KEY,user_id int,level int,kind text);
            CREATE TABLE "{schema}".experience_meta(block_id bigint,block_kind text,activity_version bigint);
            INSERT INTO "{schema}".experience_map VALUES({int(user_id)},42);
            INSERT INTO "{schema}".block VALUES(200,{int(user_id)},2,'EXPERIENCE');
            INSERT INTO "{schema}".experience_meta VALUES(200,'EXPERIENCE',7);
        """)
        session = await repo.sessions.get_or_create_session(user_id, "200")
        turn = TurnInput(
            user_id=user_id,
            session_id=session.session_id,
            activity_id="200",
            request_id=uuid4(),
            user_message="안녕",
        )
        started = await repo.turns.begin_turn(turn)

        async def run(**changes) -> ExecutionCheck:
            values = {
                "user_id": user_id,
                "session_id": session.session_id,
                "request_id": str(turn.request_id),
                "owner_token": UUID(started.request.owner_token),
                "activity_id": "200",
            }
            return await ExperienceMapRepository(pool).check_execution(
                repo.requests, **{**values, **changes}
            )

        run.pool, run.request_id = pool, str(turn.request_id)
        yield run
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


async def _set_lease(repo, request_id: str, seconds: int) -> None:
    await repo.requests._pool.execute(
        "UPDATE ai_experience_request SET lease_expires_at="
        "clock_timestamp()+make_interval(secs => $2) WHERE request_id=$1",
        UUID(request_id),
        seconds,
    )


@pytest.mark.asyncio
async def test_running_request_passes_and_its_lease_is_extended(check, repo, user_id):
    await _set_lease(repo, check.request_id, 10)
    before = await repo.requests.get_request(user_id, check.request_id)
    assert await check() == ExecutionCheck("200", True, False, 7)
    after = await repo.requests.get_request(user_id, check.request_id)
    assert (after.lease_expires_at - before.lease_expires_at).total_seconds() > 200


@pytest.mark.asyncio
async def test_each_reason_to_stop_is_reported(check, repo, user_id):
    assert (await check(session_id=str(uuid4()))).session_activity_id is None
    assert (await check(owner_token=uuid4())).renewed is False
    assert (await check(request_id=str(uuid4()))).renewed is False
    assert (await check(activity_id="999")).activity_version is None
    other = await check(user_id=str(int(user_id) + 1))
    assert other == ExecutionCheck(None, False, False, None)

    await check.pool.execute("UPDATE experience_meta SET activity_version=8")
    assert (await check()).activity_version == 8
    await repo.requests.request_cancellation(user_id, check.request_id)
    assert (await check()).cancelled is True


@pytest.mark.asyncio
async def test_expired_lease_is_not_revived(check, repo, user_id):
    await _set_lease(repo, check.request_id, -1)
    before = await repo.requests.get_request(user_id, check.request_id)
    assert (await check()).renewed is False
    after = await repo.requests.get_request(user_id, check.request_id)
    assert after.lease_expires_at == before.lease_expires_at
