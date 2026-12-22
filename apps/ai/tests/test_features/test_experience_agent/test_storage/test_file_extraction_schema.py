"""프로그램 설명: 파일 추출 테이블의 저장 및 제약 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 추출 버전·실행권·페이지 제약 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 시도 횟수 migration 순차 적용 검증 [FO-248] |
"""

from pathlib import Path
from uuid import uuid4

import asyncpg
import pytest


@pytest.mark.asyncio
async def test_extraction_and_units_are_constrained(clean_db):
    attachment, extraction, owner = uuid4(), uuid4(), uuid4()
    await clean_db.execute("INSERT INTO attachment(id) VALUES($1)", attachment)
    try:
        await clean_db.execute(
            """INSERT INTO ai_file_extraction
            (id,user_id,attachment_id,source_version,pipeline_version,extractor,status)
            VALUES($1,9000001,$2,'gcs:1','extract-v1','parser','pending')""",
            extraction,
            attachment,
        )
        with pytest.raises(asyncpg.UniqueViolationError):
            await clean_db.execute(
                """INSERT INTO ai_file_extraction
                (id,user_id,attachment_id,source_version,pipeline_version,extractor,status)
                VALUES($1,9000001,$2,'gcs:1','extract-v1','parser','pending')""",
                uuid4(),
                attachment,
            )
        with pytest.raises(asyncpg.CheckViolationError):
            await clean_db.execute(
                "UPDATE ai_file_extraction SET status='running' WHERE id=$1", extraction
            )
        await clean_db.execute(
            """UPDATE ai_file_extraction SET status='running',owner_token=$2,
            lease_expires_at=now()+interval '1 minute' WHERE id=$1""",
            extraction,
            owner,
        )
        await clean_db.execute(
            """INSERT INTO ai_file_extraction_unit
            (id,extraction_id,unit_no,location_type,text,status)
            VALUES($1,$2,1,'segment','테스트 원문','completed')""",
            uuid4(),
            extraction,
        )
        await clean_db.execute(
            """INSERT INTO ai_file_extraction_unit
            (id,extraction_id,unit_no,location_type,status,error_code)
            VALUES($1,$2,2,'segment','failed','VLM_TIMEOUT')""",
            uuid4(),
            extraction,
        )
        with pytest.raises(asyncpg.UniqueViolationError):
            await clean_db.execute(
                """INSERT INTO ai_file_extraction_unit
                (id,extraction_id,unit_no,location_type,status)
                VALUES($1,$2,1,'segment','empty')""",
                uuid4(),
                extraction,
            )
        with pytest.raises(asyncpg.CheckViolationError):
            await clean_db.execute(
                """INSERT INTO ai_file_extraction_unit
                (id,extraction_id,unit_no,location_type,status)
                VALUES($1,$2,3,'segment','failed')""",
                uuid4(),
                extraction,
            )
        await clean_db.execute(
            """UPDATE ai_file_extraction SET status='partial',unit_count=2,
            owner_token=NULL,lease_expires_at=NULL WHERE id=$1""",
            extraction,
        )
        assert (
            await clean_db.fetchval(
                "SELECT count(*) FROM ai_file_extraction_unit WHERE extraction_id=$1", extraction
            )
            == 2
        )
    finally:
        await clean_db.execute("DELETE FROM ai_file_extraction WHERE id=$1", extraction)
        await clean_db.execute("DELETE FROM attachment WHERE id=$1", attachment)


@pytest.mark.asyncio
async def test_migration_matches_test_schema(clean_db):
    schema = "extract_migration_" + uuid4().hex
    folder = Path(__file__).resolve().parents[4] / "app/db/migrations"
    migrations = [
        folder / "20261217_ai_file_extraction.sql",
        folder / "20261218_ai_file_extraction_attempts.sql",
    ]
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    try:
        async with clean_db.acquire() as conn:
            await conn.execute(f'SET search_path TO "{schema}", public')
            try:
                await conn.execute("CREATE TABLE attachment (id uuid PRIMARY KEY)")
                # 날짜순 적용과 재실행 모두 같은 구조여야 한다.
                for _ in range(2):
                    for migration in migrations:
                        await conn.execute(migration.read_text())
                query = """SELECT c.relname, a.attname, pg_catalog.format_type(a.atttypid,a.atttypmod), a.attnotnull
                    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
                    JOIN pg_namespace n ON n.oid=c.relnamespace
                    WHERE n.nspname=$1 AND c.relname IN ('ai_file_extraction','ai_file_extraction_unit')
                      AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,2"""
                actual = await conn.fetch(query, schema)
                expected = await conn.fetch(query, "public")
                assert actual and actual == expected
                for name in ("ai_file_extraction", "ai_file_extraction_unit"):
                    assert await conn.fetchval(
                        "SELECT relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname=$2",
                        schema,
                        name,
                    )
                    assert (
                        await conn.fetchval(
                            "SELECT count(*) FROM pg_policies WHERE schemaname=$1 AND tablename=$2",
                            schema,
                            name,
                        )
                        == 0
                    )
            finally:
                await conn.execute("RESET search_path")
    finally:
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')
