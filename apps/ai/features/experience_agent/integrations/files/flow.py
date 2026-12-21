"""프로그램 설명: 활동 첨부파일 추출 준비 흐름

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 권한 확인·저장 결과 재사용·다운로드·형식별(TXT·MD·PDF·이미지·DOCX·PPTX) 추출·저장 연결·PPTX 규칙 버전·integrations/files 패키지로 이동, 다운로드 오류 재시도 여부 전달, 부분 결과 보존, 실패 기록 실패·실행권 상실 시 상태 재확인 [FO-248] |
| 2026.12.19 | 최진혁 | 시각 결과 검증 규칙 버전을 추출 버전에 반영 [FO-248] |
"""

import asyncio
import hashlib
from collections.abc import AsyncGenerator, AsyncIterator, Iterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import BinaryIO, Literal
from uuid import UUID

from features.experience_agent.integrations.files.attachments import (
    ATTACHMENT_MAX_BYTES,
    AttachmentResolveClient,
    AttachmentResolveError,
    FailedAttachment,
    ResolvedAttachment,
)
from features.experience_agent.integrations.files.catalog import (
    ActivityFile,
    ActivityFileRepository,
)
from features.experience_agent.integrations.files.download import (
    AttachmentDownloader,
    AttachmentDownloadError,
    AttachmentFileError,
)
from features.experience_agent.integrations.files.extraction import visual_worker
from features.experience_agent.integrations.files.extraction.docx import (
    DOCX_CONTENT_TYPE,
    DOCX_RULES,
    DocxExtractionError,
    docx_has_visuals,
    extract_docx_text_units,
    extract_docx_visual_units,
)
from features.experience_agent.integrations.files.extraction.job import (
    failure_code,
    run_extraction_job,
)
from features.experience_agent.integrations.files.extraction.office import converter_version
from features.experience_agent.integrations.files.extraction.pptx import (
    PPTX_CONTENT_TYPE,
    PPTX_RULES,
    extract_pptx_units,
)
from features.experience_agent.integrations.files.extraction.text import extract_text_units
from features.experience_agent.integrations.files.extraction.visual import (
    VISUAL_RULES,
    PageRunner,
    extract_visual_units,
)
from features.experience_agent.storage.file_extraction import (
    ExtractionLeaseLostError,
    ExtractionRecord,
    ExtractionUnit,
    FailedUnit,
    FileExtractionRepository,
)

# 추출 규칙을 바꾸면 올려 기존 결과를 재사용하지 않게 한다.
_RULES = "1"
_TEXT_TYPES = frozenset({"text/plain", "text/markdown"})
_VISUAL_TYPES = frozenset({"application/pdf", "image/png", "image/jpeg"})
# 처음 시도와 자동 재시도 한 번. 계속 실패하는 페이지로 비용이 반복되지 않게 한다.
MAX_ATTEMPTS = 2
# 다운로드를 다시 하면 해결될 수 있는 실패.
_RETRYABLE_DOWNLOAD = frozenset({"network_error", "http_error", "url_expired"})

Kind = Literal["text", "docx", "pptx", "visual"]
Status = Literal["completed", "partial", "failed", "in_progress"]


class FileSourceError(Exception):
    """원본을 받지 못한 이유. URL·응답 본문은 담지 않는다."""

    def __init__(self, code: str, *, retryable: bool) -> None:
        self.code = code
        self.retryable = retryable
        super().__init__(code)


@dataclass(frozen=True)
class PreparedFile:
    """추출 준비 결과. 원문은 담지 않으며 읽기는 extraction_id로 한다."""

    file: ActivityFile
    status: Status
    extraction_id: UUID | None = None
    extractor: str | None = None
    unit_count: int | None = None
    failed_units: tuple[FailedUnit, ...] = ()
    error_code: str | None = None
    reused: bool = False


def _mime(content_type: str) -> str:
    return content_type.split(";", 1)[0].strip().lower()


def _kind(content_type: str) -> Kind | None:
    mime = _mime(content_type)
    if mime in _TEXT_TYPES:
        return "text"
    if mime == DOCX_CONTENT_TYPE:
        return "docx"
    if mime == PPTX_CONTENT_TYPE:
        return "pptx"
    if mime in _VISUAL_TYPES:
        return "visual"
    return None


def _visual_version() -> str:
    prompt = hashlib.sha256(visual_worker.PROMPT.encode()).hexdigest()[:8]
    # 시각 결과 검증 규칙이 바뀌면 PDF·이미지·변환 문서의 저장 결과를 다시 만든다.
    return f"visual-{_RULES}-{VISUAL_RULES}:{visual_worker.MODEL}:{prompt}:{visual_worker.MAX_OUTPUT_TOKENS}"


async def _versions(kind: Kind) -> dict[str, str]:
    """경로별 추출 버전. 같은 원본이라도 규칙·모델·변환기가 바뀌면 새로 추출한다."""
    if kind == "text":
        return {"parser": f"text-{_RULES}"}
    if kind == "visual":
        return {"pyzerox": _visual_version()}
    converted = f"{_visual_version()}:libreoffice-{await converter_version()}"
    if kind == "pptx":
        return {"pyzerox": f"pptx-{PPTX_RULES}-{converted}"}
    return {
        "parser": f"docx-text-{DOCX_RULES}",
        "pyzerox": converted,
    }


async def _from_sync(units: Iterator[ExtractionUnit]) -> AsyncGenerator[ExtractionUnit, None]:
    """파서 결과를 구간마다 이벤트 루프에 양보하며 전달한다."""
    for unit in units:
        yield unit
        await asyncio.sleep(0)


class FileExtractionFlow:
    """파일 하나를 읽을 수 있게 준비한다. 사용자 ID는 서버 인증 정보에서만 받는다."""

    def __init__(
        self,
        *,
        catalog: ActivityFileRepository,
        repository: FileExtractionRepository,
        resolver: AttachmentResolveClient,
        downloader: AttachmentDownloader,
        runner: PageRunner | None = None,
    ) -> None:
        self._catalog = catalog
        self._repository = repository
        self._resolver = resolver
        self._downloader = downloader
        self._runner = runner

    async def is_extraction_in_progress(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
    ) -> bool:
        """다른 요청이 이 파일의 추출 실행권을 활성 상태로 보유 중인지 읽기 전용으로 확인한다."""
        file = await self._access(user_id, activity_id, attachment_id, request_id)
        kind = _kind(file.content_type)
        if kind is None:
            return False
        versions = await _versions(kind)
        record = await self._find(file, user_id, versions)
        return bool(record is not None and record.status == "running" and record.lease_active)

    async def ensure_file_extracted(
        self,
        *,
        user_id: int,
        activity_id: int,
        attachment_id: UUID,
        request_id: UUID,
    ) -> PreparedFile:
        """저장된 추출이 있으면 재사용하고 없으면 원본을 받아 추출·저장한다."""
        file = await self._access(user_id, activity_id, attachment_id, request_id)
        if file.size_bytes > ATTACHMENT_MAX_BYTES:
            return PreparedFile(file, "failed", error_code="file_too_large")
        kind = _kind(file.content_type)
        if kind is None:
            return PreparedFile(file, "failed", error_code="unsupported_file_type")
        versions = await _versions(kind)
        record = await self._find(file, user_id, versions)
        reusable = await self._reuse(file, user_id, record)
        if reusable:
            return reusable

        source = await self._source(user_id, file)
        async with self._download(user_id, file, source) as stream:
            try:
                extractor = await self._extractor(kind, stream)
            except DocxExtractionError as error:
                # 판별할 수 없는 DOCX를 '이미지 없음'으로 추출하지 않는다.
                return PreparedFile(file, "failed", error_code=error.code)
            lease = await self._repository.claim(
                user_id=user_id,
                attachment_id=file.attachment_id,
                source_version=file.source_version,
                pipeline_version=versions[extractor],
                extractor=extractor,
                max_attempts=MAX_ATTEMPTS,
            )
            if lease is None:
                # 다른 요청이 먼저 확보했거나 시도 한도에 이르렀다.
                record = await self._find(file, user_id, versions)
                return await self._reuse(file, user_id, record, force=True) or PreparedFile(
                    file, "in_progress"
                )
            failure_recorded = False
            fail_lease_lost = False

            def mark_recorded() -> None:
                nonlocal failure_recorded
                failure_recorded = True

            def mark_fail_lease_lost() -> None:
                nonlocal fail_lease_lost
                fail_lease_lost = True

            try:
                await run_extraction_job(
                    lambda existing: self._units(kind, extractor, file, stream, existing),
                    repository=self._repository,
                    lease=lease,
                    on_failure_recorded=mark_recorded,
                    on_lease_lost=mark_fail_lease_lost,
                )
            except ExtractionLeaseLostError:
                # 실행권을 잃은 뒤 상태를 다시 확인해 교체 실행 중인지·재시도 한도 도달인지 구분한다.
                record = await self._find(file, user_id, versions)
                return await self._reuse(file, user_id, record, force=True) or PreparedFile(
                    file, "in_progress", extraction_id=lease.extraction_id
                )
            except Exception as error:
                if fail_lease_lost:
                    # 실패 기록 중 실행권이 이미 교체된 경우 최신 저장 상태를 조회해 반환한다.
                    record = await self._find(file, user_id, versions)
                    return await self._reuse(file, user_id, record, force=True) or PreparedFile(
                        file, "in_progress", extraction_id=lease.extraction_id
                    )
                if not failure_recorded:
                    # 실패 기록을 저장하지 못한 경우 현재 호출이 만든 running 행을 진행 중으로 오판하지 않는다.
                    return PreparedFile(
                        file,
                        "failed",
                        extraction_id=lease.extraction_id,
                        extractor=extractor,
                        error_code=failure_code(error),
                    )
        # 추출하는 동안 삭제·연결 해제된 파일의 결과는 반환하지 않는다.
        file = await self._access(user_id, activity_id, attachment_id, request_id)
        record = await self._find(file, user_id, versions)
        return await self._result(file, user_id, record, reused=False)

    async def _access(
        self, user_id: int, activity_id: int, attachment_id: UUID, request_id: UUID
    ) -> ActivityFile:
        return await self._catalog.get_readable_file(
            user_id=user_id,
            activity_id=activity_id,
            attachment_id=attachment_id,
            request_id=request_id,
        )

    async def _find(
        self, file: ActivityFile, user_id: int, versions: dict[str, str]
    ) -> ExtractionRecord | None:
        return await self._repository.find(
            user_id=user_id,
            attachment_id=file.attachment_id,
            source_version=file.source_version,
            pipeline_versions=list(versions.values()),
        )

    async def _reuse(
        self,
        file: ActivityFile,
        user_id: int,
        record: ExtractionRecord | None,
        *,
        force: bool = False,
    ) -> PreparedFile | None:
        """다시 추출할 필요가 없으면 결과를, 추출해야 하면 None을 반환한다."""
        if record is None:
            return None
        if record.status == "running" and record.lease_active:
            return PreparedFile(file, "in_progress", extraction_id=record.extraction_id)
        if record.status == "completed":
            return await self._result(file, user_id, record, reused=True)
        if record.attempt_count >= MAX_ATTEMPTS or force:
            if record.status == "running":
                if record.has_partial_result:
                    return await self._result(
                        file, user_id, record, reused=True, error_code="extraction_interrupted"
                    )
                # 실행 중 중단된 뒤 한도에 이른 기록은 실패로 본다.
                return PreparedFile(
                    file,
                    "failed",
                    extraction_id=record.extraction_id,
                    extractor=record.extractor,
                    error_code="extraction_interrupted",
                    reused=True,
                )
            return await self._result(file, user_id, record, reused=True)
        return None

    async def _result(
        self,
        file: ActivityFile,
        user_id: int,
        record: ExtractionRecord | None,
        *,
        reused: bool,
        error_code: str | None = None,
    ) -> PreparedFile:
        if record is None or record.status == "pending":
            return PreparedFile(file, "in_progress")
        if record.status == "running":
            if record.lease_active or not record.has_partial_result:
                return PreparedFile(file, "in_progress", extraction_id=record.extraction_id)
        status: Status = (
            "partial"
            if record.has_partial_result and record.status in ("failed", "running")
            else record.status
        )
        failed = await self._repository.failed_units(
            user_id=user_id, extraction_id=record.extraction_id
        )
        return PreparedFile(
            file,
            status,
            extraction_id=record.extraction_id,
            extractor=record.extractor,
            unit_count=record.unit_count,
            failed_units=tuple(failed),
            error_code=error_code or record.error_code,
            reused=reused,
        )

    async def _source(self, user_id: int, file: ActivityFile) -> ResolvedAttachment:
        try:
            result = await self._resolver.resolve(
                user_id=str(user_id), request_id=str(file.request_id)
            )
        except AttachmentResolveError as error:
            raise FileSourceError(
                error.code or "resolve_failed", retryable=error.recovery != "stop"
            ) from None
        except Exception:
            raise FileSourceError("resolve_failed", retryable=True) from None
        for item in result.files:
            if item.attachment_id == file.attachment_id:
                if isinstance(item, FailedAttachment):
                    raise FileSourceError(item.code, retryable=item.recovery == "retry")
                return item
        raise FileSourceError("attachment_missing", retryable=False)

    @asynccontextmanager
    async def _download(
        self, user_id: int, file: ActivityFile, source: ResolvedAttachment
    ) -> AsyncIterator[BinaryIO]:
        """다운로드 실패만 원본 오류로 바꾸고 임시 파일은 블록이 끝나면 닫는다."""
        try:
            async with self._downloader.download(
                user_id=str(user_id), request_id=str(file.request_id), attachment=source
            ) as (_, stream):
                yield stream
        except AttachmentFileError as error:
            raise FileSourceError(
                error.result.code, retryable=error.result.recovery == "retry"
            ) from None
        except AttachmentDownloadError as error:
            retryable = (
                error.retryable
                if error.retryable is not None
                else error.code in _RETRYABLE_DOWNLOAD
            )
            raise FileSourceError(error.code, retryable=retryable) from None

    async def _extractor(self, kind: Kind, stream: BinaryIO) -> Literal["parser", "pyzerox"]:
        if kind == "text":
            return "parser"
        if kind in ("visual", "pptx"):
            return "pyzerox"
        return "pyzerox" if await asyncio.to_thread(docx_has_visuals, stream) else "parser"

    def _units(
        self,
        kind: Kind,
        extractor: str,
        file: ActivityFile,
        stream: BinaryIO,
        existing: dict[int, ExtractionUnit],
    ) -> AsyncGenerator[ExtractionUnit, None]:
        stream.seek(0)
        if kind == "text":
            return _from_sync(extract_text_units(stream, content_type=file.content_type))
        if kind == "visual":
            return extract_visual_units(
                stream,
                content_type=file.content_type,
                runner=self._runner,
                existing_units=existing,
            )
        if kind == "pptx":
            return extract_pptx_units(stream, runner=self._runner, existing_units=existing)
        if extractor == "parser":
            return _from_sync(extract_docx_text_units(stream))
        return extract_docx_visual_units(stream, runner=self._runner, existing_units=existing)
