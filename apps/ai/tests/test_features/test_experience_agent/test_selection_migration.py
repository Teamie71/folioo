"""프로그램 설명: 경험 선택 마이그레이션의 실행과 재실행 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 테스트 전용 스키마에서 마이그레이션 두 번 적용·RLS 켜짐 검증 [FO-252] |
"""

from pathlib import Path
from uuid import uuid4

import pytest


@pytest.mark.asyncio
async def test_selection_migration_is_repeatable_and_enables_rls(db_pool):
    """테스트 전용 스키마에서 실제 SQL을 두 번 적용한다."""
    migration = (
        Path(__file__).resolve().parents[3]
        / "app/db/migrations/20261220_ai_experience_selection.sql"
    ).read_text(encoding="utf-8")
    schema = f"selection_migration_{uuid4().hex}"
    async with db_pool.acquire() as conn:
        await conn.execute(f'CREATE SCHEMA "{schema}"')
        try:
            await conn.execute(f'SET search_path TO "{schema}", public')
            await conn.execute(migration)
            await conn.execute(migration)
            assert await conn.fetchval(
                "SELECT relrowsecurity FROM pg_class WHERE oid = $1::regclass",
                f"{schema}.ai_experience_selection",
            )
        finally:
            await conn.execute("RESET search_path")
            await conn.execute(f'DROP SCHEMA "{schema}" CASCADE')
