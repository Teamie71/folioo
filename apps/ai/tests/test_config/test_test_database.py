"""프로그램 설명: 테스트 DB 주소 누락·원격 주소 사용 시 접속하지 않는지 검증

작성자: 미확인
최초 작성일: 2026.10.29
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 로컬 `_test` DB 외 주소 거절 검증 추가·사용자 정보에 쉼표가 있는 로컬 주소 검증 [FO-247] |
"""

import os
from pathlib import Path

import pytest


@pytest.fixture
def test_config(request):
    path = Path(__file__).resolve().parents[1] / "conftest.py"
    return request.config.pluginmanager.get_plugin(str(path))


@pytest.mark.parametrize("test_url", [None, "", "   "])
def test_requires_explicit_test_database_url(monkeypatch, test_url, test_config):
    """테스트 DB 주소가 없거나 공백뿐이면 개발 DB로 대체하지 않고 오류를 내는지 검증한다."""
    monkeypatch.setenv("DATABASE_URL", "postgresql://localhost/development")
    if test_url is None:
        monkeypatch.delenv("EXPMAP_TEST_DATABASE_URL", raising=False)
    else:
        monkeypatch.setenv("EXPMAP_TEST_DATABASE_URL", test_url)

    with pytest.raises(pytest.UsageError, match="EXPMAP_TEST_DATABASE_URL이 필요합니다"):
        test_config._database_url()


def test_uses_explicit_test_database_url(monkeypatch, test_config):
    monkeypatch.setenv("DATABASE_URL", "postgresql://localhost/development")
    monkeypatch.setenv("EXPMAP_TEST_DATABASE_URL", " postgresql://localhost/folioo_ai_test ")

    assert test_config._database_url() == "postgresql://localhost/folioo_ai_test"


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://postgres@127.0.0.1:55432/folioo_ai_test",
        "postgres://postgres:postgres@127.0.0.1:5432/folioo_ai_test",
        "postgresql://postgres:pass,word@127.0.0.1:5432/folioo_ai_test",
        "postgresql://postgres@[::1]:55432/folioo_ai_test?sslmode=disable",
    ],
)
def test_accepts_local_test_database(monkeypatch, test_config, url):
    monkeypatch.setenv("EXPMAP_TEST_DATABASE_URL", url)

    assert test_config._database_url() == url


@pytest.mark.parametrize(
    "url",
    [
        # 원격 호스트 (Supabase 등)
        "postgresql://postgres:pw@db.abcd.supabase.co:5432/folioo_ai_test",
        # 로컬이지만 개발·checkpoint DB
        "postgresql://postgres@127.0.0.1:55432/folioo_expmap",
        "postgresql://postgres@127.0.0.1:55432/folioo_checkpoint",
        "postgresql://postgres@127.0.0.1:55432/",
        # 연결 옵션으로 호스트·DB를 바꾸는 주소
        "postgresql://postgres@127.0.0.1/folioo_ai_test?host=db.abcd.supabase.co",
        "postgresql://postgres@127.0.0.1/folioo_ai_test?HOSTADDR=10.0.0.1",
        "postgresql://postgres@127.0.0.1/folioo_ai_test?dbname=postgres",
        "postgresql://postgres@127.0.0.1/folioo_ai_test?service=prod",
        # 여러 호스트·호스트 없음·잘못된 형식
        "postgresql://postgres@127.0.0.1,db.abcd.supabase.co/folioo_ai_test",
        "postgresql:///folioo_ai_test",
        "postgresql://postgres@127.0.0.1:notaport/folioo_ai_test",
        "mysql://root@127.0.0.1/folioo_ai_test",
    ],
)
def test_rejects_non_local_or_non_test_database(monkeypatch, test_config, url):
    """테스트는 DDL·삭제를 실행하므로 로컬 `_test` DB가 아니면 접속 전에 거절한다."""
    monkeypatch.setenv("EXPMAP_TEST_DATABASE_URL", url)

    with pytest.raises(pytest.UsageError, match="EXPMAP_TEST_DATABASE_URL"):
        test_config._database_url()


def test_disables_every_langsmith_tracing_switch():
    """개인 .env의 추적 설정과 관계없이 테스트 내용은 LangSmith로 전송하지 않는다."""
    from langsmith.utils import tracing_is_enabled

    for name in ("LANGSMITH_TRACING", "LANGSMITH_TRACING_V2", "LANGCHAIN_TRACING_V2"):
        assert os.environ[name] == "false"
    assert not tracing_is_enabled()
