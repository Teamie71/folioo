"""프로그램 설명: checkpointer 연결과 읽기 전용 스키마 검사 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 자동 DDL 금지·누락 스키마 시작 차단 검증 [FO-247] |
"""

import os
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest
from psycopg import OperationalError
from psycopg.errors import UndefinedColumn, UndefinedTable
from psycopg_pool import AsyncConnectionPool

from common.checkpointer import factory


class DummyPool:
    """테스트용 연결 풀 더블"""

    def __init__(self, *, versions=None, failure=None):
        self.versions = factory._SCHEMA_VERSIONS if versions is None else versions
        self.failure = failure
        self.queries = []

    @asynccontextmanager
    async def connection(self):
        yield self

    async def execute(self, query):
        self.queries.append(query)
        if self.failure is not None:
            raise self.failure
        return self

    async def fetchall(self):
        return [(version,) for version in self.versions]


class DummyCheckpointer:
    """테스트용 Checkpointer 더블"""

    def __init__(self):
        self.setup_called = False

    async def setup(self) -> None:
        """초기화 호출 여부 기록"""
        self.setup_called = True


@pytest.fixture(autouse=True)
def clear_checkpointer() -> None:
    """테스트마다 checkpointer 싱글톤 초기화"""
    factory.reset_checkpointer()
    yield
    factory.reset_checkpointer()


def _mock_pool(captured: dict):
    @asynccontextmanager
    async def _pool_factory(conninfo: str, **kwargs):
        pool = DummyPool()
        captured["conninfo"] = conninfo
        yield pool

    return _pool_factory


def _mock_saver(captured: dict):
    def _saver_factory(pool):
        dummy = DummyCheckpointer()
        captured["checkpointer"] = dummy
        return dummy

    return _saver_factory


@pytest.mark.asyncio
async def test_get_checkpointer_singleton(monkeypatch):
    """동일한 인스턴스가 반환되는지 테스트"""
    captured: dict[str, object] = {}
    monkeypatch.setenv("CHECKPOINT_DATABASE_URL", "postgresql://checkpoint-db")
    monkeypatch.setattr(factory, "AsyncConnectionPool", _mock_pool(captured))
    monkeypatch.setattr(factory, "AsyncPostgresSaver", _mock_saver(captured))

    async with factory.setup_checkpointer():
        first = factory.get_checkpointer()
        second = factory.get_checkpointer()

        assert first is second
        assert captured["conninfo"] == "postgresql://checkpoint-db"
        assert captured["checkpointer"].setup_called is False


@pytest.mark.asyncio
async def test_setup_checkpointer_does_not_fall_back_to_database_url(monkeypatch):
    """DATABASE_URL이 있어도 checkpoint DB로 재사용하지 않는다.

    fallback이 남아 있으면 경험 맵 DB에 LangGraph checkpoint 테이블이 생성된다.
    """
    captured: dict[str, object] = {}
    monkeypatch.delenv("CHECKPOINT_DATABASE_URL", raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgresql://experience-map-db")
    monkeypatch.setattr(factory, "AsyncConnectionPool", _mock_pool(captured))
    monkeypatch.setattr(factory, "AsyncPostgresSaver", _mock_saver(captured))

    with pytest.raises(ValueError, match="CHECKPOINT_DATABASE_URL"):
        async with factory.setup_checkpointer():
            pass

    assert "conninfo" not in captured


@pytest.mark.asyncio
async def test_setup_checkpointer_uses_dedicated_url(monkeypatch):
    """DATABASE_URL과 별개로 CHECKPOINT_DATABASE_URL을 사용한다."""
    captured: dict[str, object] = {}
    monkeypatch.setenv("DATABASE_URL", "postgresql://experience-map-db")
    monkeypatch.setenv("CHECKPOINT_DATABASE_URL", "postgresql://checkpoint-db")
    monkeypatch.setattr(factory, "AsyncConnectionPool", _mock_pool(captured))
    monkeypatch.setattr(factory, "AsyncPostgresSaver", _mock_saver(captured))

    async with factory.setup_checkpointer():
        assert factory.get_checkpointer() is captured["checkpointer"]

    assert captured["conninfo"] == "postgresql://checkpoint-db"


@pytest.mark.asyncio
async def test_reset_checkpointer_returns_new_instance(monkeypatch):
    """reset 후 새로운 인스턴스가 생성되는지 테스트"""
    created: list[DummyCheckpointer] = []

    @asynccontextmanager
    async def _mock_pool_factory(conninfo: str, **kwargs):
        yield DummyPool()

    def _mock_saver_factory(pool):
        dummy = DummyCheckpointer()
        created.append(dummy)
        return dummy

    monkeypatch.setenv("CHECKPOINT_DATABASE_URL", "postgresql://checkpoint-db")
    monkeypatch.setattr(factory, "AsyncConnectionPool", _mock_pool_factory)
    monkeypatch.setattr(factory, "AsyncPostgresSaver", _mock_saver_factory)

    async with factory.setup_checkpointer():
        first = factory.get_checkpointer()
        factory.reset_checkpointer()

        with pytest.raises(RuntimeError):
            factory.get_checkpointer()

    async with factory.setup_checkpointer():
        second = factory.get_checkpointer()

    assert first is not second
    assert created == [first, second]


@pytest.mark.asyncio
async def test_setup_checkpointer_requires_database_url(monkeypatch):
    """체크포인터 DB URL이 없으면 예외를 발생시킨다."""
    monkeypatch.delenv("CHECKPOINT_DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    with pytest.raises(ValueError, match="CHECKPOINT_DATABASE_URL 환경변수"):
        async with factory.setup_checkpointer():
            pass


def test_get_checkpointer_raises_when_not_initialized():
    """초기화 전 get_checkpointer 호출 시 예외를 발생시킨다."""
    with pytest.raises(RuntimeError, match="Checkpointer가 초기화되지 않았습니다"):
        factory.get_checkpointer()


@pytest.mark.asyncio
async def test_schema_validation_only_reads():
    """서버 시작 검사는 SELECT만 수행하고 테이블·이력을 변경하지 않는다."""
    pool = DummyPool()
    await factory._validate_schema(pool)
    assert len(pool.queries) == 4
    assert all(query.startswith("SELECT ") for query in pool.queries)


@pytest.mark.asyncio
@pytest.mark.parametrize("versions", [[], [0, 1, 9], [*factory._SCHEMA_VERSIONS, 10]])
async def test_schema_version_mismatch_fails_without_changes(versions):
    """누락·미래 스키마는 자동 보정하지 않고 명확하게 차단한다."""
    pool = DummyPool(versions=versions)
    with pytest.raises(RuntimeError, match="스키마 버전"):
        await factory._validate_schema(pool)
    assert len(pool.queries) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", [UndefinedTable(), UndefinedColumn()])
async def test_missing_schema_fails_without_setup(failure):
    """준비되지 않은 DB에 자동으로 테이블·컬럼을 만들지 않는다."""
    with pytest.raises(RuntimeError, match="스키마를 먼저"):
        await factory._validate_schema(DummyPool(failure=failure))


@pytest.mark.asyncio
@pytest.mark.parametrize("url", ["", " ", "\n\t"])
async def test_blank_checkpoint_url_never_opens_pool(monkeypatch, url):
    """공백 주소를 기본 PostgreSQL 접속으로 해석하지 않고 연결 전에 거절한다."""
    captured = {}
    monkeypatch.setenv("CHECKPOINT_DATABASE_URL", url)
    monkeypatch.setattr(factory, "AsyncConnectionPool", _mock_pool(captured))
    monkeypatch.setattr(factory, "AsyncPostgresSaver", _mock_saver(captured))
    with pytest.raises(ValueError, match="CHECKPOINT_DATABASE_URL"):
        async with factory.setup_checkpointer():
            pass
    assert "conninfo" not in captured


class FakeConnection(SimpleNamespace):
    """연결 하나의 테스트 대역"""

    __eq__ = object.__eq__
    __hash__ = object.__hash__


@pytest.fixture
def checked(monkeypatch):
    """실제로 확인한 연결을 기록하고 시각을 직접 움직인다."""
    state = SimpleNamespace(connections=[], now=1000.0)

    async def check(conn):
        state.connections.append(conn)
        if conn.closed:
            raise OperationalError("끊긴 연결")

    monkeypatch.setattr(factory, "_CHECK_CONNECTION", check)
    monkeypatch.setattr(factory, "time", SimpleNamespace(monotonic=lambda: state.now))
    return state


@pytest.mark.asyncio
async def test_only_new_or_idle_connection_is_checked(checked):
    """방금 쓴 연결은 바로 쓰고, 처음이거나 30초를 쉰 연결은 확인한다."""
    check, first, second = (
        factory.IdleConnectionCheck(),
        FakeConnection(closed=False),
        FakeConnection(closed=False),
    )
    await check(first)
    for _ in range(5):
        checked.now += 29
        await check(first)
    assert checked.connections == [first]
    # 쉰 시간은 연결마다 따로 잰다.
    await check(second)
    checked.now += 30
    await check(first)
    assert checked.connections == [first, second, first]


@pytest.mark.asyncio
async def test_closed_connection_is_reported_even_if_just_used(checked):
    check, conn = factory.IdleConnectionCheck(), FakeConnection(closed=False)
    await check(conn)
    conn.closed = True
    with pytest.raises(OperationalError):
        await check(conn)


@pytest.mark.asyncio
async def test_pool_replaces_connection_lost_while_idle(db_pool, monkeypatch):
    """쉬는 동안 서버가 끊은 연결은 오류 없이 새 연결로 바뀐다."""
    clock = SimpleNamespace(now=1000.0)
    monkeypatch.setattr(factory, "time", SimpleNamespace(monotonic=lambda: clock.now))
    async with AsyncConnectionPool(
        conninfo=os.environ["EXPMAP_TEST_DATABASE_URL"].strip(),
        min_size=1,
        max_size=1,
        check=factory.IdleConnectionCheck(),
        kwargs={"autocommit": True},
    ) as pool:

        async def backend_pid() -> int:
            async with pool.connection() as conn:
                return (await (await conn.execute("SELECT pg_backend_pid()")).fetchone())[0]

        lost = await backend_pid()
        assert await db_pool.fetchval("SELECT pg_terminate_backend($1)", lost)
        clock.now += 60
        assert await backend_pid() != lost


@pytest.mark.asyncio
async def test_setup_checkpointer_checks_only_idle_connections(monkeypatch):
    captured: dict[str, object] = {}

    @asynccontextmanager
    async def pool_factory(**kwargs):
        captured.update(kwargs)
        yield DummyPool()

    monkeypatch.setenv("CHECKPOINT_DATABASE_URL", "postgresql://checkpoint-db")
    monkeypatch.setattr(factory, "AsyncConnectionPool", pool_factory)
    monkeypatch.setattr(factory, "AsyncPostgresSaver", _mock_saver(captured))
    async with factory.setup_checkpointer():
        pass
    assert isinstance(captured["check"], factory.IdleConnectionCheck)
    assert captured["min_size"] == 1
