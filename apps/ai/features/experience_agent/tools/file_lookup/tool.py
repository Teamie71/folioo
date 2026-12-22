"""프로그램 설명: 파일 조회 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 입력 계약·py-zerox 추출 모델 방침 정의 [FO-247] |
| 2026.12.18 | 최진혁 | 파일 찾기·원문 읽기·내용 검색 핸들러, 원문 근거·이어 읽기 cursor·조회 한도·일시 오류 재시도, 남은 입력 한도에 들어가는 만큼 한 번에 읽기·범위 생략 시 전체 읽기 안내·안 들어가면 자동 나눠 읽기·조각 요약·추출 중 대기·검색 조각 다시 읽기 안내, 범위 이어 읽기 cursor 끝 위치·추출본 ID, 요약 실패 시 나머지 취소, 안내 포함 맞춤 읽기, 경과 시간 기준 추출 대기, cursor와 범위 동시 지정 차단, 원문 없는 실패 결과의 실패 위치 목록을 입력 한도에 맞춤·검색 발췌 잘림 표시, 실패 위치 축소 시 안내문도 다시 구성·파일 밖 시작 위치에는 cursor 미발급 [FO-248] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/file_lookup.py`에서 `tools/file_lookup/tool.py`로 이동 [FO-252] |
| 2026.12.21 | 최진혁 | 요약 결과 안내에 파일 전체 경험 정리는 file_id로 experience_organize 호출 추가 [FO-252] |

## 역할

첨부 찾기·원본 조회·추출·추출 원문 보관·검색·읽기를 연결한다.
원본은 메인 서버·GCS가 보관하고, 읽은 범위·실패 범위·출처를 구분해 반환한다.
VLM 추출은 py-zerox + Gemini 3.1 Flash Lite를 사용하고 파서 경로는 별도로 유지한다.
사용자·활동은 서버가 확인한 실행 문맥에서만 가져온다.
"""

import asyncio
import re
import time
from collections.abc import Callable
from typing import Literal, Self
from uuid import UUID

import asyncpg
from pydantic import Field, JsonValue, model_validator

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.config import load_execution_settings
from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.integrations.files.attachments import AttachmentResolveClient
from features.experience_agent.integrations.files.catalog import (
    ActivityFileRepository,
    FileAccessError,
)
from features.experience_agent.integrations.files.download import AttachmentDownloader
from features.experience_agent.integrations.files.extraction.visual import PageRunner
from features.experience_agent.integrations.files.flow import FileExtractionFlow
from features.experience_agent.integrations.files.reader import (
    FAILED_NOTICE_PREFIX,
    MORE_NOTICE,
    FileInfo,
    FileReader,
    Position,
    ReadResult,
    SearchResult,
    location_label,
    range_label,
)
from features.experience_agent.integrations.files.summary import (
    MAX_SUMMARY_CHUNKS,
    SUMMARY_CHUNK_CHARS,
    SUMMARY_CONCURRENCY,
    Summarize,
    chunk_text,
    model_summarizer,
)
from features.experience_agent.storage.file_extraction import FileExtractionRepository
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolInput,
    ToolResult,
)

# 한 요청에서 파일 조회 도구를 부를 수 있는 횟수. 읽는 양은 입력 한도로 따로 제한한다.
MAX_CALLS_PER_REQUEST = 30
# 일시 장애는 도구 안에서 한 번만 다시 시도한다.
RETRY_DELAY_SECONDS = 0.5
# 다른 요청이 같은 파일을 추출 중이면 도구 안에서 잠시 기다려 반복 호출을 막는다.
IN_PROGRESS_WAIT_SECONDS = 60.0
IN_PROGRESS_POLL_SECONDS = 3.0
# 남은 입력 한도에 들어가는 만큼 한 번에 읽는다. 한 번에 읽는 양의 상한이다.
MAX_READ_CHARS = 1_000_000
# 이후 도구 호출·답변을 위해 입력 한도에서 비워 둘 비율.
KEEP_INPUT_RATIO = 0.3
# 입력 한도에 맞춰 줄여 읽을 때의 최소 글자 수. 이보다 작으면 이번 요청에서 그만 읽는다.
MIN_READ_CHARS = 200
_CURSOR = re.compile(r"([0-9]{1,9}):([0-9]{1,9})(?::([0-9]{1,9}))?(?:@([0-9a-fA-F-]{36}))?")
_OFFSET = re.compile(r"[0-9]{1,9}")
_TERM_SEPARATOR = re.compile(r"[,\n]")


class FileLookupInput(ToolInput):
    """파일 찾기·원문 읽기·내용 검색. file_id는 기존 attachment ID다."""

    action: Literal["search", "read", "search_content"] = Field(
        description=(
            '할 일. 값은 "search"(첨부 목록), "read"(원문 읽기), "search_content"(원문 검색) 중 하나. '
            "이 값들은 입력 항목 이름이 아닙니다."
        )
    )
    activity_id: BigintId | None = Field(
        default=None, description="생략. 현재 대화의 활동만 조회할 수 있습니다."
    )
    file_id: UUID | None = Field(
        default=None,
        description="read·search_content에 필요한 search 결과의 file_id(UUID). 파일명이 아닙니다.",
    )
    query: str | None = Field(
        default=None,
        description="search: 파일명 검색어(선택). search_content: 검색어, 여러 개는 쉼표로 구분",
    )
    page_start: int | None = Field(
        default=None,
        ge=1,
        description="read 시작 쪽. 생략하면 파일 전체. 사용자가 쪽·구간을 지정했거나 검색·요약에서 찾은 위치를 다시 읽을 때만 사용",
    )
    page_end: int | None = Field(
        default=None,
        ge=1,
        description="read 끝 쪽(포함). 생략하면 파일 전체. 사용자가 쪽·구간을 지정했거나 검색·요약에서 찾은 위치를 다시 읽을 때만 사용",
    )
    unit_start: int | None = Field(
        default=None,
        ge=1,
        description="쪽이 없는 파일의 시작 구간. 생략하면 파일 전체. 사용자가 쪽·구간을 지정했거나 검색·요약에서 찾은 위치를 다시 읽을 때만 사용",
    )
    unit_end: int | None = Field(
        default=None,
        ge=1,
        description="쪽이 없는 파일의 끝 구간(포함). 생략하면 파일 전체. 사용자가 쪽·구간을 지정했거나 검색·요약에서 찾은 위치를 다시 읽을 때만 사용",
    )
    cursor: str | None = Field(
        default=None,
        description="이어 읽기: 직전 read 결과의 next_cursor. search 다음 목록: next_cursor",
    )
    limit: int = Field(default=20, ge=1, le=50, description="search 파일 수·검색 결과 수")

    @model_validator(mode="after")
    def require_file_and_range(self) -> Self:
        if self.action != "search" and self.file_id is None:
            raise ValueError("원문 조회에는 file_id가 필요합니다.")
        if self.action == "search_content" and not (self.query and self.query.strip()):
            raise ValueError("내용 검색에는 검색어가 필요합니다.")
        page = self.page_start is not None or self.page_end is not None
        unit = self.unit_start is not None or self.unit_end is not None
        if page and unit:
            raise ValueError("페이지와 구간을 함께 지정할 수 없습니다.")
        for start, end in ((self.page_start, self.page_end), (self.unit_start, self.unit_end)):
            if end is not None and (start is None or end < start):
                raise ValueError("끝 위치는 시작 위치 이상이어야 합니다.")
        return self


def encode_cursor(
    position: Position | None,
    end_unit: int | None = None,
    extraction_id: UUID | None = None,
) -> str | None:
    if position is None:
        return None
    base = (
        f"{position.unit_no}:{position.offset}:{end_unit}"
        if end_unit is not None
        else f"{position.unit_no}:{position.offset}"
    )
    return f"{base}@{extraction_id}" if extraction_id is not None else base


def _decode_cursor(cursor: str) -> tuple[Position, int | None, UUID | None]:
    match = _CURSOR.fullmatch(cursor.strip())
    if not match:
        raise ToolDispatchError(
            "invalid_cursor", "cursor에는 직전 결과의 next_cursor 값을 그대로 넣어주세요."
        )
    unit_no = int(match.group(1))
    offset = int(match.group(2))
    end_unit = int(match.group(3)) if match.group(3) is not None else None
    extraction_id: UUID | None = None
    if match.group(4) is not None:
        try:
            extraction_id = UUID(match.group(4))
        except ValueError:
            raise ToolDispatchError(
                "invalid_cursor", "cursor에는 직전 결과의 next_cursor 값을 그대로 넣어주세요."
            ) from None
    if unit_no < 1 or (end_unit is not None and end_unit < unit_no):
        raise ToolDispatchError(
            "invalid_cursor", "cursor에는 직전 결과의 next_cursor 값을 그대로 넣어주세요."
        )
    return Position(unit_no, offset), end_unit, extraction_id


def _file_data(info: FileInfo) -> dict[str, JsonValue]:
    return {
        "file_id": str(info.attachment_id),
        "filename": info.filename,
        "total_units": info.total_units,
        "location_type": info.location_type,
    }


def _source(info: FileInfo, unit_no: int, location_type: str, start: int, end: int, text: str):
    """같은 추출 결과의 같은 위치는 같은 식별값·원문이 되도록 만든다."""
    source_id = f"file:{info.attachment_id}:{info.extraction_id}:{unit_no}:{start}-{end}"
    return SourceEvidence(
        source_id=source_id,
        kind="file",
        text=text,
        location={
            "file_id": str(info.attachment_id),
            "filename": info.filename,
            "location": location_label(location_type, unit_no),
            "location_type": location_type,
            "unit_no": unit_no,
            "start_offset": start,
            "end_offset": end,
        },
    )


def _failed(result: ReadResult | SearchResult) -> list[JsonValue]:
    return [
        {"location": location_label(f.location_type, f.unit_no), "error_code": f.error_code}
        for f in result.failed_units
    ]


def _fit_failed_locations(
    output: ToolResult, fits: Callable[[ToolResult], bool]
) -> ToolResult | None:
    """원문 없이 실패 위치만 많은 결과를 입력 한도에 맞춘다. 앞 위치부터 남기고 생략 수를 알린다.

    실패 위치를 모두 빼도 맞지 않으면 None을 돌려 호출한 쪽이 context_full로 처리하게 한다.
    """
    if fits(output):
        return output
    locations = list(output.data.get("failed_locations") or [])
    keep = len(locations) // 2
    while True:
        omitted = len(locations) - keep
        # 실패 위치를 모두 나열한 안내문도 남긴 위치만으로 다시 만든다.
        kept_places = ", ".join(str(item["location"]) for item in locations[:keep])
        data = {
            **output.data,
            "failed_locations": locations[:keep],
            "failed_locations_omitted": omitted,
            "notices": [
                *(
                    notice
                    for notice in output.data.get("notices", [])
                    if not str(notice).startswith(FAILED_NOTICE_PREFIX)
                ),
                f"추출하지 못한 위치가 {len(locations)}곳 있습니다"
                + (f"(표시: {kept_places})" if keep else "")
                + f". {omitted}곳은 생략했습니다.",
            ],
        }
        trimmed = output.model_copy(update={"data": data})
        if fits(trimmed):
            return trimmed
        if keep == 0:
            return None
        keep //= 2


class FileLookupTool:
    """에이전트의 file_lookup 호출을 파일 찾기·읽기·검색 기능에 연결한다."""

    def __init__(
        self,
        *,
        catalog: ActivityFileRepository,
        reader: FileReader,
        retry_delay: float = RETRY_DELAY_SECONDS,
        wait_limit: float = IN_PROGRESS_WAIT_SECONDS,
        poll_interval: float = IN_PROGRESS_POLL_SECONDS,
        summarize: Summarize | None = None,
    ) -> None:
        self._summarize = summarize
        self._catalog = catalog
        self._reader = reader
        self._retry_delay = retry_delay
        self._wait_limit = wait_limit
        self._poll_interval = poll_interval

    async def __call__(
        self, arguments: FileLookupInput, context: ToolExecutionContext
    ) -> ToolResult:
        if context.call_counts.get("file_lookup", 0) >= MAX_CALLS_PER_REQUEST:
            raise ToolDispatchError(
                "lookup_limit_reached",
                f"이번 요청의 파일 조회 한도({MAX_CALLS_PER_REQUEST}회)에 도달했습니다. "
                "확인한 내용과 확인하지 못한 범위를 구분해 답하고, 전체를 읽었다고 하지 마세요.",
            )
        user_id = int(context.request.user_id)
        activity_id = int(context.request.activity_id)
        if arguments.activity_id is not None and int(arguments.activity_id) != activity_id:
            raise ToolDispatchError(
                "activity_mismatch", "현재 대화의 활동에 첨부된 파일만 조회할 수 있습니다."
            )
        if arguments.action == "search":
            return await self._search(arguments, context, user_id, activity_id)
        try:
            request_id = await self._catalog.latest_request_id(
                user_id=user_id, activity_id=activity_id, attachment_id=arguments.file_id
            )
        except FileAccessError as error:
            # 잘못된 file_id로 멈추지 않도록 현재 활동의 올바른 파일 ID를 함께 돌려준다.
            files, _ = await self._file_list(context, user_id, activity_id, None, 20)
            return ToolResult(
                data={
                    "status": "failed",
                    "file": {"file_id": str(arguments.file_id)},
                    "error_code": error.code,
                    "available_files": files,
                    "notices": [
                        "이 file_id는 현재 활동의 첨부가 아닙니다. available_files에서 "
                        "요청에 맞는 file_id를 골라 다시 호출하고, 파일이 없다고 단정하지 마세요."
                        if files
                        else "현재 활동에 첨부된 파일이 없습니다."
                    ],
                }
            )
        scope = {
            "user_id": user_id,
            "activity_id": activity_id,
            "attachment_id": arguments.file_id,
            "request_id": request_id,
        }
        if arguments.action == "read":
            return await self._read(arguments, scope, context)
        return await self._search_content(arguments, scope, context)

    async def _retrying(self, call, *, still_in_progress=None):
        """다른 요청의 추출은 기한 안에서 기다리고, 다운로드·조회의 일시 장애는 한 번 더 시도한다."""
        result = await call()
        if result.status == "in_progress":
            deadline = time.monotonic() + self._wait_limit
            while result.status == "in_progress":
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    break
                await asyncio.sleep(min(self._poll_interval, remaining))
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    break
                if still_in_progress is not None:
                    try:
                        busy = await asyncio.wait_for(still_in_progress(), timeout=remaining)
                    except TimeoutError:
                        break
                    if busy:
                        continue
                    # 다른 요청의 실행이 끝난 뒤에는 대기 기한으로 자체 추출을 취소하지 않는다.
                    result = await call()
                else:
                    try:
                        result = await asyncio.wait_for(call(), timeout=remaining)
                    except TimeoutError:
                        break
        if result.status == "failed" and result.retryable:
            await asyncio.sleep(self._retry_delay)
            result = await call()
        return result

    async def _file_list(
        self,
        context: ToolExecutionContext,
        user_id: int,
        activity_id: int,
        query: str | None,
        limit: int,
        offset: int = 0,
    ) -> tuple[list[JsonValue], int | None]:
        page = await self._catalog.search_activity_files(
            user_id=user_id, activity_id=activity_id, query=query, limit=limit, offset=offset
        )
        current = {a.attachment_id for a in context.request.attachments if a.attachment_id}
        files: list[JsonValue] = [
            {
                "file_id": str(f.attachment_id),
                "filename": f.filename,
                "content_type": f.content_type,
                "request_id": str(f.request_id),
                "attached_at": f.attached_at.isoformat(),
                "attached_this_turn": f.attachment_id in current,
                "readable": f.readable,
            }
            for f in page.files
        ]
        return files, page.next_offset

    async def _search(
        self,
        arguments: FileLookupInput,
        context: ToolExecutionContext,
        user_id: int,
        activity_id: int,
    ) -> ToolResult:
        offset = 0
        if arguments.cursor:
            if not _OFFSET.fullmatch(arguments.cursor.strip()):
                raise ToolDispatchError(
                    "invalid_cursor", "cursor에는 직전 search 결과의 next_cursor를 넣어주세요."
                )
            offset = int(arguments.cursor)
        files, next_offset = await self._file_list(
            context, user_id, activity_id, arguments.query, arguments.limit, offset
        )
        notices = []
        if not files:
            if arguments.query:
                notices.append("조건에 맞는 첨부파일이 없습니다.")
            elif offset > 0:
                notices.append("지정한 위치 이후에 더 이상 첨부파일이 없습니다.")
            else:
                notices.append("이 활동에 첨부된 파일이 없습니다.")
        elif len(files) > 1:
            notices.append(
                "후보가 여러 개입니다. 요청에 맞는 파일이 분명하지 않으면 사용자에게 선택을 요청하세요."
            )
        return ToolResult(
            data={
                "status": "ok",
                "files": files,
                "next_cursor": None if next_offset is None else str(next_offset),
                "notices": notices,
            }
        )

    async def _read(
        self, arguments: FileLookupInput, scope: dict, context: ToolExecutionContext
    ) -> ToolResult:
        start = arguments.page_start or arguments.unit_start
        end = arguments.page_end or arguments.unit_end
        if arguments.cursor and (start is not None or end is not None):
            raise ToolDispatchError(
                "invalid_position", "cursor와 시작·끝 위치를 함께 지정할 수 없습니다."
            )
        position, cursor_end, cursor_extraction_id = (
            _decode_cursor(arguments.cursor) if arguments.cursor else (None, None, None)
        )
        if cursor_end is not None:
            end = cursor_end
        if position is None and start is not None:
            position = Position(start)
        first = position or Position(1)

        async def read(max_chars: int | None) -> ReadResult:
            async def call():
                if end is None:
                    return await self._reader.read_extracted_file(
                        **scope, start=position, max_chars=max_chars
                    )
                return await self._reader.read_extracted_range(
                    **scope,
                    start_unit=first.unit_no,
                    end_unit=end,
                    start_offset=first.offset,
                    max_chars=max_chars,
                )

            return await self._retrying(
                call, still_in_progress=lambda: self._reader.is_in_progress(**scope)
            )

        if context.fits is None:
            result = await read(None)
            if (
                cursor_extraction_id is not None
                and result.file.extraction_id is not None
                and result.file.extraction_id != cursor_extraction_id
            ):
                return _extraction_changed(result.file)
            return self._read_output(result, end)

        def fits(output: ToolResult) -> bool:
            return context.fits(output, KEEP_INPUT_RATIO)

        # 남은 입력 한도에 들어가면 요청 범위를 한 번에 모두 돌려준다.
        result = await read(MAX_READ_CHARS)
        if (
            cursor_extraction_id is not None
            and result.file.extraction_id is not None
            and result.file.extraction_id != cursor_extraction_id
        ):
            return _extraction_changed(result.file)
        output = self._read_output(result, end)
        if fits(output):
            return output
        if not result.passages:
            # 원문이 없는 실패 결과도 크면 실패 위치 목록을 줄여 한도를 지킨다.
            return _fit_failed_locations(output, fits) or _context_full(result.file, first, end)
        # 파일 끝까지 읽는 요청이면 자동으로 나눠 읽고 조각별 요약을 돌려준다.
        notices: list[str] = []
        if end is None and self._summarize is not None:
            summarized = await self._summarized_read(scope, first, context)
            if summarized is not None:
                return summarized
            notices.append(
                "나눠 읽기 요약에 실패해 들어가는 만큼만 원문으로 읽었습니다. "
                "나머지는 next_cursor로 이어 읽으세요."
            )

        def with_notices(candidate_output: ToolResult) -> ToolResult:
            if not notices:
                return candidate_output
            return candidate_output.model_copy(
                update={
                    "data": {
                        **candidate_output.data,
                        "notices": [*candidate_output.data["notices"], *notices],
                    }
                }
            )

        # 먼저 최소 읽기 길이가 안내를 포함해 들어가는지 검사한 뒤, 들어가면 더 큰 양을 탐색한다.
        total_chars = _read_length(result)
        min_chars = min(MIN_READ_CHARS, total_chars)
        min_output = with_notices(self._read_output(await read(min_chars), end))
        if not fits(min_output):
            return _context_full(result.file, first, end)
        best: ToolResult = min_output
        low, high = min_chars, total_chars
        while high - low > max(MIN_READ_CHARS, high // 20):
            middle = (low + high) // 2
            candidate = await read(middle)
            output = with_notices(self._read_output(candidate, end))
            if fits(output):
                best, low = output, middle
            else:
                high = middle
        return best

    async def _summarized_read(
        self, scope: dict, first: Position, context: ToolExecutionContext
    ) -> ToolResult | None:
        """원문을 조각으로 나눠 읽고 요약한다. 요약할 수 없으면 None을 돌려준다."""
        chunks: list[tuple[ReadResult, Position]] = []
        position: Position | None = first
        while position is not None and len(chunks) < MAX_SUMMARY_CHUNKS:

            async def call(start=position):
                return await self._reader.read_extracted_file(
                    **scope, start=start, max_chars=SUMMARY_CHUNK_CHARS
                )

            result = await self._retrying(
                call, still_in_progress=lambda: self._reader.is_in_progress(**scope)
            )
            if result.status not in ("completed", "partial"):
                return None
            if result.passages:
                chunks.append((result, position))
            position = result.next_position
        if not chunks:
            return None
        request = context.request.user_message or ""
        limit = asyncio.Semaphore(SUMMARY_CONCURRENCY)

        async def summarize(result: ReadResult) -> str:
            async with limit:
                return await self._summarize(
                    request, chunk_text([(p.location, p.text) for p in result.passages])
                )

        failed = False
        try:
            async with asyncio.TaskGroup() as group:
                tasks = [group.create_task(summarize(result)) for result, _ in chunks]
        except* Exception:
            failed = True
        if failed:
            return None
        summaries = [task.result() for task in tasks]
        # 요약도 입력 한도에 들어가는 만큼만 돌려주고 나머지는 이어 읽을 위치를 준다.
        for count in range(len(chunks), 0, -1):
            rest = chunks[count][1] if count < len(chunks) else position
            output = _summary_output(chunks[:count], summaries[:count], rest)
            if context.fits is None or context.fits(output, KEEP_INPUT_RATIO):
                return output
        return None

    def _read_output(self, result: ReadResult, end: int | None) -> ToolResult:
        sources = tuple(
            _source(
                result.file,
                p.unit_no,
                result.file.location_type or "segment",
                p.start_offset,
                p.end_offset,
                p.text,
            )
            for p in result.passages
        )
        total = result.file.total_units or 0
        effective_end = min(end, total) if end is not None and total > 0 else end
        next_cursor = encode_cursor(result.next_position, effective_end, result.file.extraction_id)
        readable = result.status in ("completed", "partial")
        # 범위 읽기를 끝낸 것과 파일 끝까지 읽은 것을 구분한다.
        reached_end = readable and next_cursor is None and (end is None or end >= total)
        notices = list(result.notices)
        if readable and next_cursor is None and not reached_end:
            notices.append(
                f"요청한 범위만 읽었습니다. 파일은 전체 {total}개 위치까지 있으며 "
                "나머지는 읽지 않았습니다."
            )
        return ToolResult(
            data={
                "status": result.status,
                "mode": "original",
                "file": _file_data(result.file),
                "passages": [
                    {
                        "source_id": source.source_id,
                        "location": p.location,
                        "start_offset": p.start_offset,
                        "end_offset": p.end_offset,
                        "unit_complete": p.unit_complete,
                    }
                    for source, p in zip(sources, result.passages, strict=True)
                ],
                "read_range": result.read_range,
                "next_cursor": next_cursor,
                "reached_end": reached_end,
                "failed_locations": _failed(result),
                "error_code": result.error_code,
                "retryable": result.retryable,
                "notices": notices,
            },
            sources=sources,
        )

    async def _search_content(
        self, arguments: FileLookupInput, scope: dict, context: ToolExecutionContext
    ) -> ToolResult:
        terms = [t for t in _TERM_SEPARATOR.split(arguments.query or "") if t.strip()]
        limit = arguments.limit
        while True:

            async def call(max_hits=limit):
                return await self._reader.search_document_segments(
                    **scope, terms=terms, limit=max_hits
                )

            result = await self._retrying(
                call, still_in_progress=lambda: self._reader.is_in_progress(**scope)
            )
            output = _search_output(result)
            if context.fits is None or context.fits(output, KEEP_INPUT_RATIO):
                return output
            if not result.hits:
                return _fit_failed_locations(
                    output, lambda item: context.fits(item, KEEP_INPUT_RATIO)
                ) or _context_full(result.file, None)
            if limit <= 1:
                return _context_full(result.file, None)
            limit = max(1, min(limit, len(result.hits)) // 2)


SEARCH_EXCERPT_NOTICE = (
    "검색 결과는 일치한 곳 앞뒤 일부만 담습니다. 답하기 전에 그 위치를 read의 "
    "page_start·page_end(쪽이 없으면 unit_start·unit_end)로 읽어 빠진 내용이 없는지 확인하세요."
)


def _search_output(result: SearchResult) -> ToolResult:
    sources = tuple(
        _source(
            result.file,
            h.unit_no,
            result.file.location_type or "segment",
            h.start_offset,
            h.end_offset,
            h.text,
        )
        for h in result.hits
    )
    return ToolResult(
        data={
            "status": result.status,
            "file": _file_data(result.file),
            "hits": [
                {
                    "source_id": source.source_id,
                    "location": h.location,
                    "terms": list(h.terms),
                    # 일치한 글자가 발췌 밖까지 이어지면 그 위치를 read로 다시 읽어야 한다.
                    **({"match_cut": True} if h.match_cut else {}),
                }
                for source, h in zip(sources, result.hits, strict=True)
            ],
            "total_matches": result.total_matches,
            "matched_terms": list(result.matched_terms),
            "unmatched_terms": list(result.unmatched_terms),
            "failed_locations": _failed(result),
            "error_code": result.error_code,
            "retryable": result.retryable,
            "notices": [*result.notices, *([SEARCH_EXCERPT_NOTICE] if result.hits else [])],
        },
        sources=sources,
    )


def _summary_output(
    chunks: list[tuple[ReadResult, Position]], summaries: list[str], rest: Position | None
) -> ToolResult:
    first, last = chunks[0][0], chunks[-1][0]
    info = first.file
    location_type = info.location_type or "segment"
    next_cursor = encode_cursor(rest, extraction_id=info.extraction_id)
    notices = [
        "파일이 한 번에 담기지 않아 자동으로 나눠 읽고 조각별로 요약했습니다. "
        "요약은 원문 근거가 아닙니다. 경험 정리는 file_id를 experience_organize에 넣으세요. "
        "쪽 원문은 page_start·page_end(없으면 unit_start·unit_end)로 다시 읽어 근거로 쓰세요."
    ]
    for result, _ in chunks:
        notices.extend(n for n in result.notices if n != MORE_NOTICE and n not in notices)
    if next_cursor is not None:
        notices.append("아직 요약하지 않은 범위가 있습니다. next_cursor로 이어 읽으세요.")
    return ToolResult(
        data={
            "status": "partial" if any(r.status == "partial" for r, _ in chunks) else "completed",
            "mode": "summary",
            "file": _file_data(info),
            "summaries": [
                {"read_range": result.read_range, "summary": summary}
                for (result, _), summary in zip(chunks, summaries, strict=True)
            ],
            "read_range": range_label(
                location_type,
                chunks[0][1].unit_no,
                last.passages[-1].unit_no,
                info.total_units or 0,
            ),
            "next_cursor": next_cursor,
            "reached_end": next_cursor is None,
            "failed_locations": _failed(first),
            "error_code": None,
            "retryable": False,
            "notices": notices,
        }
    )


def _read_length(result: ReadResult) -> int:
    return sum(p.end_offset - p.start_offset for p in result.passages)


def _context_full(
    info: FileInfo, position: Position | None, end_unit: int | None = None
) -> ToolResult:
    """이번 요청에 더 담을 수 없을 때 읽지 못한 위치를 알려 다음 요청에서 이어 읽게 한다."""
    total = info.total_units or 0
    effective_end = min(end_unit, total) if end_unit is not None and total > 0 else end_unit
    if position is not None and total > 0 and position.unit_no > total:
        # 파일 밖 시작 위치로는 이어 읽을 수 없으므로 cursor를 만들지 않는다.
        position = None
    return ToolResult(
        data={
            "status": "failed",
            "file": _file_data(info),
            "error_code": "context_full",
            "next_cursor": encode_cursor(position, effective_end, info.extraction_id),
            "reached_end": False,
            "retryable": False,
            "notices": [
                "이번 요청에서는 더 읽을 수 없습니다(입력 한도). 파일 조회를 더 호출하지 말고 "
                "지금까지 읽은 내용으로 답하세요. 읽지 못한 범위가 있다는 것과 다음 요청에서 "
                "이어 읽을 수 있다는 것을 사용자에게 알리고, 전체를 읽었다고 하지 마세요."
            ],
        }
    )


def _extraction_changed(info: FileInfo) -> ToolResult:
    """이어 읽기 대상 추출 버전이 바뀌었을 때 처음부터 다시 읽도록 안내한다."""
    return ToolResult(
        data={
            "status": "failed",
            "file": _file_data(info),
            "error_code": "extraction_changed",
            "next_cursor": None,
            "reached_end": False,
            "retryable": False,
            "notices": [
                "파일 추출 버전이 바뀌어 이전 이어 읽기 위치를 사용할 수 없습니다. "
                "cursor 없이 파일을 처음부터 다시 읽으세요."
            ],
        }
    )


def build_file_lookup(
    pool: asyncpg.Pool,
    *,
    resolver: AttachmentResolveClient | None = None,
    downloader: AttachmentDownloader | None = None,
    runner: PageRunner | None = None,
    summarize: Summarize | None = None,
) -> FileLookupTool:
    """같은 DB 연결로 첨부 조회·추출 저장·원문 읽기를 묶는다."""
    resolver = resolver or AttachmentResolveClient()
    catalog = ActivityFileRepository(pool)
    repository = FileExtractionRepository(pool)
    flow = FileExtractionFlow(
        catalog=catalog,
        repository=repository,
        resolver=resolver,
        downloader=downloader or AttachmentDownloader(resolver),
        runner=runner,
    )
    return FileLookupTool(
        catalog=catalog,
        reader=FileReader(flow=flow, repository=repository),
        summarize=summarize or model_summarizer(load_execution_settings().model),
    )
