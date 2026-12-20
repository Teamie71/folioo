"""프로그램 설명: 파일 추출 기록과 실행권 관리 저장소

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 추출 실행권 확보·갱신·구간 저장·종료 [FO-248] |
| 2026.12.18 | 최진혁 | 추출 결과 조회·실패 구간 조회와 시도 횟수 한도, 글자 수 기준 구간 범위 읽기, 부분 결과 보존 조회, 상태·구간 한 시점 스냅샷 읽기 [FO-248] |
"""

from dataclasses import dataclass
from typing import Literal, Self
from uuid import UUID, uuid4

import asyncpg
from pydantic import BaseModel, ConfigDict, Field, model_validator


class ExtractionLeaseLostError(Exception):
    """실행권이 없거나 만료되어 저장하지 못한다."""


class ExtractionIncompleteError(Exception):
    """전체 구간이 기록되지 않아 성공·부분 성공으로 종료할 수 없다."""


class ExtractionUnit(BaseModel):
    """추출한 한 페이지 또는 구간의 결과."""

    model_config = ConfigDict(frozen=True, extra="forbid")
    unit_no: int = Field(ge=1)
    location_type: Literal["original_page", "converted_page", "segment"]
    text: str = ""
    status: Literal["completed", "empty", "failed"]
    error_code: str | None = None
    error_message: str | None = None

    @model_validator(mode="after")
    def validate_result(self) -> Self:
        if self.status == "failed":
            if not self.error_code or not self.error_code.strip():
                raise ValueError("실패한 구간에는 오류 코드가 필요합니다.")
        elif self.error_code is not None or self.error_message is not None:
            raise ValueError("성공한 구간에는 오류 정보를 둘 수 없습니다.")
        if self.status == "empty" and self.text:
            raise ValueError("빈 구간에는 원문이 없어야 합니다.")
        return self


@dataclass(frozen=True)
class ExtractionRecord:
    """원문 없이 추출 기록의 현재 상태만 담는다."""

    extraction_id: UUID
    pipeline_version: str
    extractor: str
    status: Literal["pending", "running", "completed", "partial", "failed"]
    unit_count: int | None
    attempt_count: int
    error_code: str | None
    lease_active: bool
    has_partial_result: bool = False


@dataclass(frozen=True)
class FailedUnit:
    unit_no: int
    location_type: str
    error_code: str


@dataclass(frozen=True)
class StoredUnit:
    unit_no: int
    location_type: str
    text: str
    status: str
    error_code: str | None


@dataclass(frozen=True)
class UnitSnapshot:
    """한 읽기 시점에서 확인한 추출 상태와 구간 목록."""

    status: Literal["completed", "partial", "failed", "in_progress"]
    unit_count: int | None
    units: tuple[StoredUnit, ...] = ()
    failed_units: tuple[FailedUnit, ...] = ()
    has_text: bool = False
    error_code: str | None = None


@dataclass(frozen=True)
class ExtractionLease:
    extraction_id: UUID
    user_id: int
    owner_token: UUID


class FileExtractionRepository:
    """인증과 파일 상태 확인을 마친 호출에 추출 결과 저장을 제공한다."""

    def __init__(self, pool: asyncpg.Pool, *, lease_seconds: int = 120) -> None:
        if lease_seconds <= 0:
            raise ValueError("실행권 유효 시간은 양수여야 합니다.")
        self._pool = pool
        self._lease_seconds = lease_seconds

    async def claim(
        self,
        *,
        user_id: int,
        attachment_id: UUID,
        source_version: str,
        pipeline_version: str,
        extractor: Literal["parser", "pyzerox"],
        max_attempts: int | None = None,
    ) -> ExtractionLease | None:
        """새 작업 또는 재시도·만료 작업을 한 호출만 원자적으로 확보한다.

        max_attempts를 주면 시도 횟수가 한도에 이른 기록은 다시 확보하지 않는다.
        """
        if max_attempts is not None and max_attempts < 1:
            raise ValueError("시도 한도는 1 이상이어야 합니다.")
        token = uuid4()
        row = await self._pool.fetchrow(
            """INSERT INTO ai_file_extraction
                (id,user_id,attachment_id,source_version,pipeline_version,extractor,
                 status,owner_token,lease_expires_at,attempt_count)
                VALUES($1,$2,$3,$4,$5,$6,'running',$7,
                       clock_timestamp()+make_interval(secs => $8),1)
                ON CONFLICT (user_id,attachment_id,source_version,pipeline_version)
                DO UPDATE SET status='running',owner_token=EXCLUDED.owner_token,
                    lease_expires_at=clock_timestamp()+make_interval(secs => $8),error_code=NULL,
                    error_message=NULL,attempt_count=ai_file_extraction.attempt_count+1,
                    updated_at=clock_timestamp()
                WHERE ai_file_extraction.extractor=EXCLUDED.extractor AND
                    ($9::int IS NULL OR ai_file_extraction.attempt_count < $9) AND
                    (ai_file_extraction.status IN ('pending','failed','partial') OR
                     (ai_file_extraction.status='running' AND
                      ai_file_extraction.lease_expires_at <= clock_timestamp()))
                RETURNING id""",
            uuid4(),
            user_id,
            attachment_id,
            source_version,
            pipeline_version,
            extractor,
            token,
            self._lease_seconds,
            max_attempts,
        )
        return ExtractionLease(row["id"], user_id, token) if row else None

    async def find(
        self,
        *,
        user_id: int,
        attachment_id: UUID,
        source_version: str,
        pipeline_versions: list[str],
    ) -> ExtractionRecord | None:
        """같은 원본 버전에서 후보 추출 버전 중 가장 최근 기록을 찾는다."""
        row = await self._pool.fetchrow(
            """SELECT id,pipeline_version,extractor,status,unit_count,attempt_count,error_code,
                      (status='running' AND lease_expires_at > clock_timestamp()) AS lease_active,
                      (unit_count IS NOT NULL AND EXISTS(
                          SELECT 1 FROM ai_file_extraction_unit u
                           WHERE u.extraction_id=ai_file_extraction.id
                             AND u.status IN ('completed','empty')
                      )) AS has_partial_result
                 FROM ai_file_extraction
                WHERE user_id=$1 AND attachment_id=$2 AND source_version=$3
                  AND pipeline_version=ANY($4::text[])
                ORDER BY updated_at DESC,id DESC LIMIT 1""",
            user_id,
            attachment_id,
            source_version,
            pipeline_versions,
        )
        if row is None:
            return None
        values = dict(row)
        return ExtractionRecord(extraction_id=values.pop("id"), **values)

    async def failed_units(self, *, user_id: int, extraction_id: UUID) -> list[FailedUnit]:
        """실패한 구간의 위치와 코드만 반환하며 원문은 읽지 않는다."""
        rows = await self._pool.fetch(
            """SELECT u.unit_no,u.location_type,u.error_code FROM ai_file_extraction_unit u
                 JOIN ai_file_extraction e ON e.id=u.extraction_id
                WHERE e.id=$1 AND e.user_id=$2 AND u.status='failed' ORDER BY u.unit_no""",
            extraction_id,
            user_id,
        )
        return [FailedUnit(**dict(r)) for r in rows]

    async def read_units(
        self,
        *,
        user_id: int,
        extraction_id: UUID,
        start_unit: int = 1,
        end_unit: int | None = None,
        start_offset: int = 0,
        max_chars: int | None = None,
    ) -> list[StoredUnit]:
        """종료된 추출 또는 확정된 부분 결과가 있는 추출의 구간을 순서대로 읽는다.

        max_chars가 있으면 앞 구간까지의 글자 수가 한도를 넘기 전 구간까지만 가져온다.
        """
        rows = await self._pool.fetch(
            """SELECT unit_no,location_type,text,status,error_code FROM (
                 SELECT u.unit_no,u.location_type,u.text,u.status,u.error_code,
                        sum(length(u.text)) OVER (ORDER BY u.unit_no) - length(u.text) AS before
                   FROM ai_file_extraction_unit u
                   JOIN ai_file_extraction e ON e.id=u.extraction_id
                  WHERE e.id=$1 AND e.user_id=$2
                    AND (
                      e.status IN ('completed','partial')
                      OR (
                        e.unit_count IS NOT NULL
                        AND (
                          e.status='failed'
                          OR (e.status='running' AND e.lease_expires_at <= clock_timestamp())
                        )
                        AND EXISTS(
                          SELECT 1 FROM ai_file_extraction_unit cu
                           WHERE cu.extraction_id=e.id AND cu.status IN ('completed','empty')
                        )
                      )
                    )
                    AND u.unit_no >= $3 AND ($4::int IS NULL OR u.unit_no <= $4)
               ) units
               WHERE $6::int IS NULL OR before - $5 < $6
               ORDER BY unit_no""",
            extraction_id,
            user_id,
            start_unit,
            end_unit,
            start_offset,
            max_chars,
        )
        return [StoredUnit(**dict(r)) for r in rows]

    async def read_snapshot(
        self,
        *,
        user_id: int,
        extraction_id: UUID,
        start_unit: int = 1,
        end_unit: int | None = None,
        start_offset: int = 0,
        max_chars: int | None = None,
    ) -> UnitSnapshot:
        """추출 상태·구간·실패 위치·원문 유무를 같은 트랜잭션 스냅샷에서 읽는다."""
        async with (
            self._pool.acquire() as conn,
            conn.transaction(isolation="repeatable_read", readonly=True),
        ):
            row = await conn.fetchrow(
                """SELECT status,unit_count,error_code,
                          (status='running' AND lease_expires_at > clock_timestamp()) AS lease_active,
                          (unit_count IS NOT NULL AND EXISTS(
                              SELECT 1 FROM ai_file_extraction_unit u
                               WHERE u.extraction_id=ai_file_extraction.id
                                 AND u.status IN ('completed','empty')
                          )) AS has_partial_result
                     FROM ai_file_extraction
                    WHERE id=$1 AND user_id=$2""",
                extraction_id,
                user_id,
            )
            if row is None:
                return UnitSnapshot("failed", None, error_code="extraction_not_found")
            if row["lease_active"]:
                return UnitSnapshot("in_progress", row["unit_count"])
            failed_rows = await conn.fetch(
                """SELECT unit_no,location_type,error_code FROM ai_file_extraction_unit
                    WHERE extraction_id=$1 AND status='failed' ORDER BY unit_no""",
                extraction_id,
            )
            failed = tuple(FailedUnit(**dict(r)) for r in failed_rows)
            status = row["status"]
            readable_status: Literal["completed", "partial"] | None
            if status in ("completed", "partial"):
                readable_status = status
            elif row["has_partial_result"] and status in ("failed", "running"):
                readable_status = "partial"
            else:
                readable_status = None
            if readable_status is None:
                error_code = (
                    "extraction_interrupted"
                    if status == "running" and not row["error_code"]
                    else row["error_code"]
                )
                return UnitSnapshot(
                    "failed",
                    row["unit_count"],
                    failed_units=failed,
                    error_code=error_code,
                )
            unit_rows = await conn.fetch(
                """SELECT unit_no,location_type,text,status,error_code FROM (
                     SELECT u.unit_no,u.location_type,u.text,u.status,u.error_code,
                            sum(length(u.text)) OVER (ORDER BY u.unit_no) - length(u.text) AS before
                       FROM ai_file_extraction_unit u
                      WHERE u.extraction_id=$1
                        AND u.unit_no >= $2 AND ($3::int IS NULL OR u.unit_no <= $3)
                   ) units
                   WHERE $5::int IS NULL OR before - $4 < $5
                   ORDER BY unit_no""",
                extraction_id,
                start_unit,
                end_unit,
                start_offset,
                max_chars,
            )
            has_text = bool(
                await conn.fetchval(
                    r"""SELECT EXISTS(SELECT 1 FROM ai_file_extraction_unit
                         WHERE extraction_id=$1 AND status='completed' AND text ~ '\S')""",
                    extraction_id,
                )
            )
            return UnitSnapshot(
                readable_status,
                row["unit_count"],
                units=tuple(StoredUnit(**dict(r)) for r in unit_rows),
                failed_units=failed,
                has_text=has_text,
                error_code=row["error_code"],
            )

    async def has_text(self, *, user_id: int, extraction_id: UUID) -> bool:
        """공백이 아닌 원문이 한 구간이라도 있는지 확인한다."""
        return await self._pool.fetchval(
            r"""SELECT EXISTS(SELECT 1 FROM ai_file_extraction_unit u
                 JOIN ai_file_extraction e ON e.id=u.extraction_id
                WHERE e.id=$1 AND e.user_id=$2 AND u.status='completed' AND u.text ~ '\S')""",
            extraction_id,
            user_id,
        )

    @property
    def lease_seconds(self) -> int:
        """실행 중 갱신 주기를 계산한다."""
        return self._lease_seconds

    async def completed_units(self, lease: ExtractionLease) -> dict[int, ExtractionUnit]:
        """현재 실행권을 확인하고 이미 완료한 구간만 가져온다."""
        async with self._pool.acquire() as conn, conn.transaction():
            await self._lock(conn, lease)
            rows = await conn.fetch(
                """SELECT unit_no,location_type,text,status FROM ai_file_extraction_unit
                   WHERE extraction_id=$1 AND status IN ('completed','empty')""",
                lease.extraction_id,
            )
            await self._lock(conn, lease)
            return {r["unit_no"]: ExtractionUnit(**dict(r)) for r in rows}

    async def renew(self, lease: ExtractionLease) -> bool:
        """만료되지 않은 현재 실행권만 연장한다."""
        row = await self._pool.fetchrow(
            """UPDATE ai_file_extraction SET lease_expires_at=clock_timestamp()+make_interval(secs => $4),
                  updated_at=clock_timestamp()
                WHERE id=$1 AND user_id=$2 AND owner_token=$3 AND status='running'
                  AND lease_expires_at > clock_timestamp() RETURNING id""",
            lease.extraction_id,
            lease.user_id,
            lease.owner_token,
            self._lease_seconds,
        )
        return row is not None

    @staticmethod
    async def _lock(conn: asyncpg.Connection, lease: ExtractionLease) -> None:
        row = await conn.fetchrow(
            """SELECT id FROM ai_file_extraction WHERE id=$1 AND user_id=$2
                AND owner_token=$3 AND status='running' AND lease_expires_at>clock_timestamp()
                FOR UPDATE""",
            lease.extraction_id,
            lease.user_id,
            lease.owner_token,
        )
        if row is None:
            raise ExtractionLeaseLostError()

    async def save_unit(self, lease: ExtractionLease, unit: ExtractionUnit) -> None:
        """실행권 확인과 저장을 같은 트랜잭션에서 수행하고 성공 구간을 덮지 않는다."""
        async with self._pool.acquire() as conn, conn.transaction():
            await self._lock(conn, lease)
            saved = await conn.fetchrow(
                """INSERT INTO ai_file_extraction_unit
                    (id,extraction_id,unit_no,location_type,text,status,error_code,error_message)
                   VALUES($1,$2,$3,$4,$5,$6,$7,$8)
                   ON CONFLICT (extraction_id,unit_no) DO UPDATE SET
                     location_type=EXCLUDED.location_type,text=EXCLUDED.text,status=EXCLUDED.status,
                     error_code=EXCLUDED.error_code,error_message=EXCLUDED.error_message,
                     updated_at=clock_timestamp()
                   WHERE ai_file_extraction_unit.status='failed'
                   RETURNING id""",
                uuid4(),
                lease.extraction_id,
                unit.unit_no,
                unit.location_type,
                unit.text,
                unit.status,
                unit.error_code,
                unit.error_message,
            )
            if saved is None:
                raise ValueError("이미 성공한 구간은 덮어쓸 수 없습니다.")
            await self._lock(conn, lease)

    async def finish(self, lease: ExtractionLease, *, unit_count: int) -> str:
        """전체 구간을 확인해 완료·부분 실패·전체 실패 상태를 계산한다."""
        if unit_count < 0:
            raise ValueError("구간 수는 음수일 수 없습니다.")
        async with self._pool.acquire() as conn, conn.transaction():
            await self._lock(conn, lease)
            row = await conn.fetchrow(
                """SELECT count(*) AS total, count(*) FILTER (WHERE status='failed') AS failed,
                          coalesce(max(unit_no),0) AS last
                   FROM ai_file_extraction_unit WHERE extraction_id=$1""",
                lease.extraction_id,
            )
            if row["total"] != unit_count or row["last"] != unit_count:
                raise ExtractionIncompleteError()
            failed = row["failed"]
            status = (
                "completed" if failed == 0 else ("failed" if failed == unit_count else "partial")
            )
            updated = await conn.fetchrow(
                """UPDATE ai_file_extraction SET status=$4,unit_count=$5,owner_token=NULL,
                     lease_expires_at=NULL,error_code=$6,error_message=NULL,updated_at=clock_timestamp()
                   WHERE id=$1 AND user_id=$2 AND owner_token=$3 AND status='running'
                     AND lease_expires_at > clock_timestamp() RETURNING id""",
                lease.extraction_id,
                lease.user_id,
                lease.owner_token,
                status,
                unit_count,
                "all_units_failed" if status == "failed" else None,
            )
            if updated is None:
                raise ExtractionLeaseLostError()
            return status

    async def fail(self, lease: ExtractionLease, *, code: str, message: str | None = None) -> None:
        """파일 전체 실패를 기록하고 현재 실행권을 해제한다."""
        if not code or not code.strip():
            raise ValueError("실패 코드가 필요합니다.")
        row = await self._pool.fetchrow(
            """UPDATE ai_file_extraction SET status='failed',owner_token=NULL,lease_expires_at=NULL,
                  error_code=$4,error_message=$5,updated_at=clock_timestamp()
                WHERE id=$1 AND user_id=$2 AND owner_token=$3 AND status='running'
                  AND lease_expires_at>clock_timestamp() RETURNING id""",
            lease.extraction_id,
            lease.user_id,
            lease.owner_token,
            code,
            message,
        )
        if row is None:
            raise ExtractionLeaseLostError()
