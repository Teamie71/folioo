"""프로그램 설명: 읽기 전용 맵 DB 조회 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-1: 기존 맵 DB 조회 검증을 신규 map_reader 참조로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 저장소 테스트 분리 및 새 정책에 필요한 보호 검증 |
| 2026.12.15 | 최진혁 | FO-245: 옛 화면 설정의 DB 조회 회귀 검증 및 30일 삭제 전용 테스트 정리 |
"""

from unittest.mock import AsyncMock

import pytest

from features.experience_agent.integrations.map_reader import ExperienceMapRepository


@pytest.mark.asyncio
async def test_retired_test_ui_flag_does_not_redirect_map_reads(monkeypatch):
    """옛 화면 설정이 남아 있어도 메모리 맵 대신 DB snapshot을 읽는다."""
    monkeypatch.setenv("EXPERIENCE_MAP_TEST_UI_ENABLED", "true")
    pool = AsyncMock()
    pool.fetchval.return_value = 7
    pool.fetch.return_value = []

    snapshot = await ExperienceMapRepository(pool).get_map_snapshot("9000001")

    assert snapshot.map_version == 7
    pool.fetchval.assert_awaited_once_with(
        "SELECT map_version FROM experience_map WHERE user_id = $1", 9000001
    )
    pool.fetch.assert_awaited_once()
