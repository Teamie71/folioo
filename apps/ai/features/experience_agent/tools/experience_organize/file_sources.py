"""프로그램 설명: 경험 정리에 파일 ID가 오면 저장된 추출 원문 전체를 근거로 불러오기

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 파일 전체 원문을 쪽 단위 근거로 불러오기(추출 대기·읽지 못한 쪽·글자 한도) [FO-252] |
| 2026.12.21 | 최진혁 | 사용자 발언에 활동 파일 이름이 있으면 그 파일을 사용(모델의 파일 ID 오기 방지) [FO-252] |

## 역할

사용자는 파일을 주고 "정리해줘"만 말한다. 모델이 긴 파일을 쪽마다 나눠 읽게 하지 않고,
정리 도구가 같은 추출 결과를 처음부터 끝까지 읽어 file_lookup과 같은 형식의 근거로 만든다.
- 현재 활동의 첨부인지 매번 확인한다. 추출 전이면 추출하고, 다른 요청이 추출 중이면 기다린다.
- 읽지 못한 쪽은 건너뛰고 알린다. 한도를 넘는 긴 파일은 앞부분만 쓰고 알린다.
"""

import asyncio
import logging
import time
from dataclasses import dataclass
from itertools import groupby
from uuid import UUID

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.integrations.files.catalog import (
    ActivityFileRepository,
    FileAccessError,
)
from features.experience_agent.integrations.files.reader import FileReader, Position, ReadResult
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.file_lookup.tool import _source

logger = logging.getLogger(__name__)

# 파일 하나에서 정리에 쓰는 최대 글자 수. 64쪽 PDF가 약 4만 6천 자다.
MAX_FILE_CHARS = 200_000
READ_CHUNK_CHARS = 50_000
IN_PROGRESS_WAIT_SECONDS = 60.0
IN_PROGRESS_POLL_SECONDS = 3.0
RETRY_DELAY_SECONDS = 0.5


@dataclass(frozen=True)
class LoadedFile:
    """파일 전체에서 읽은 근거와 빠진 부분."""

    file_id: str
    filename: str | None
    sources: tuple[SourceEvidence, ...]
    failed_units: tuple[int, ...] = ()
    truncated: bool = False
    read_error: str | None = None


class WholeFileLoader:
    """현재 활동 첨부의 추출 원문을 처음부터 끝까지 근거로 읽는다."""

    def __init__(
        self,
        *,
        catalog: ActivityFileRepository,
        reader: FileReader,
        max_chars: int = MAX_FILE_CHARS,
        wait_limit: float = IN_PROGRESS_WAIT_SECONDS,
        poll_interval: float = IN_PROGRESS_POLL_SECONDS,
        retry_delay: float = RETRY_DELAY_SECONDS,
    ) -> None:
        self._catalog = catalog
        self._reader = reader
        self._max_chars = max_chars
        self._wait_limit = wait_limit
        self._poll_interval = poll_interval
        self._retry_delay = retry_delay

    async def named_files(self, file_ids: list[str], context: ToolExecutionContext) -> list[str]:
        """사용자 발언에 활동 파일 이름이 그대로 있으면 그 파일들을 쓴다.

        모델이 긴 파일 ID를 다른 파일 것으로 옮겨 적는 일이 있다. 기준은 모델 지시가 아니라 사용자 원문이다.
        """
        message = context.request.user_message or ""
        if not message:
            return file_ids
        try:
            page = await self._catalog.search_activity_files(
                user_id=int(context.request.user_id),
                activity_id=int(context.request.activity_id),
                limit=50,
            )
        except Exception:
            return file_ids
        matches = []
        for file in page.files:
            if not file.filename:
                continue
            start = 0
            while (start := message.find(file.filename, start)) >= 0:
                matches.append((start, start + len(file.filename), str(file.attachment_id)))
                start += 1
        # 같은 구간에 이름이 같은 여러 파일이 있으면 모두 유지한다.
        indexed = sorted(enumerate(matches), key=lambda item: (item[1][0], -item[1][1]))
        kept: set[int] = set()
        furthest_end = -1
        for (_, end), group in groupby(indexed, key=lambda item: item[1][:2]):
            group_items = list(group)
            if end > furthest_end:
                kept.update(index for index, _ in group_items)
                furthest_end = end
        named = list(
            dict.fromkeys(file_id for i, (_, _, file_id) in enumerate(matches) if i in kept)
        )
        if named and set(named) != set(file_ids):
            logger.warning("사용자가 말한 파일과 모델이 고른 파일이 달라 말한 파일을 사용합니다.")
            return named
        return file_ids

    async def load(self, file_id: UUID, context: ToolExecutionContext) -> LoadedFile:
        user_id = int(context.request.user_id)
        activity_id = int(context.request.activity_id)
        try:
            request_id = await self._catalog.latest_request_id(
                user_id=user_id, activity_id=activity_id, attachment_id=file_id
            )
        except FileAccessError:
            raise ToolDispatchError(
                "unknown_file",
                "현재 활동에 첨부된 파일이 아닙니다. file_lookup search로 file_id를 확인하세요.",
            ) from None
        scope = {
            "user_id": user_id,
            "activity_id": activity_id,
            "attachment_id": file_id,
            "request_id": request_id,
        }
        sources: list[SourceEvidence] = []
        failed: list[int] = []
        extraction_id = None
        filename = None
        used = 0
        position: Position | None = None
        read_error = None
        while True:
            result = await self._read(
                scope, position, min(READ_CHUNK_CHARS, self._max_chars - used)
            )
            if result.status not in ("completed", "partial"):
                if sources:
                    read_error = result.error_code or "file_unreadable"
                    break  # 앞부분은 읽었다. 남은 부분은 빠진 것으로 알린다.
                raise ToolDispatchError(
                    result.error_code or "file_unreadable",
                    "파일 내용을 읽지 못했습니다. 사용자에게 파일을 확인해 달라고 알려주세요.",
                )
            info = result.file
            if extraction_id is None:
                extraction_id, filename = info.extraction_id, info.filename
            elif info.extraction_id != extraction_id:
                raise ToolDispatchError(
                    "extraction_changed", "파일 추출 결과가 바뀌었습니다. 다시 정리해주세요."
                )
            location_type = info.location_type or "segment"
            for passage in result.passages:
                if passage.text.strip():
                    sources.append(
                        _source(
                            info,
                            passage.unit_no,
                            location_type,
                            passage.start_offset,
                            passage.end_offset,
                            passage.text,
                        )
                    )
                    used += len(passage.text)
            failed.extend(unit.unit_no for unit in result.failed_units)
            position = result.next_position
            if position is None or used >= self._max_chars:
                break
        if not sources:
            raise ToolDispatchError(
                "no_readable_content", "파일에서 읽을 수 있는 내용을 찾지 못했습니다."
            )
        return LoadedFile(
            str(file_id),
            filename,
            tuple(sources),
            tuple(failed),
            truncated=position is not None and read_error is None,
            read_error=read_error,
        )

    async def _read(self, scope: dict, position: Position | None, max_chars: int) -> ReadResult:
        """다른 요청이 추출 중이면 기한 안에서 기다리고, 일시 장애는 한 번 더 읽는다."""

        async def call() -> ReadResult:
            return await self._reader.read_extracted_file(
                **scope, start=position, max_chars=max_chars
            )

        result = await call()
        deadline = time.monotonic() + self._wait_limit
        while result.status == "in_progress" and time.monotonic() < deadline:
            await asyncio.sleep(self._poll_interval)
            if not await self._reader.is_in_progress(**scope):
                result = await call()
        if result.status == "failed" and result.retryable:
            await asyncio.sleep(self._retry_delay)
            result = await call()
        return result


def file_notices(loaded: LoadedFile) -> list[str]:
    """빠진 쪽·한도 초과를 모델이 사용자에게 알릴 수 있게 한다."""
    name = loaded.filename or "파일"
    notices = []
    if loaded.failed_units:
        pages = ", ".join(str(unit) for unit in loaded.failed_units[:10])
        notices.append(f"{name}의 일부 쪽({pages})은 읽지 못해 정리에서 빠졌습니다.")
    if loaded.truncated:
        notices.append(f"{name}이 길어 앞부분만 정리에 사용했습니다. 사용자에게 알려주세요.")
    if loaded.read_error:
        notices.append(f"{name}의 나머지 내용을 읽지 못했습니다. 확인한 앞부분만 사용했습니다.")
    return notices


__all__ = ["LoadedFile", "WholeFileLoader", "file_notices"]
