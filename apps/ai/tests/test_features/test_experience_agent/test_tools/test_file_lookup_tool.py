"""프로그램 설명: 파일 조회 도구(file_lookup) 연결 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 찾기·읽기·이어 읽기·검색·근거 등록·범위 고정·조회 한도·재시도·실행기 연결, 한 번에 읽기·자동 나눠 읽기 요약·입력 한도 맞춤 읽기·추출 중 대기·활동 첨부 목록 Context 검증, 범위 cursor 끝 위치·추출본 변경·요약 취소·안내 포함 맞춤 읽기·대기 기한 검증, 원문 없는 실패 결과의 실패 위치 목록 축소 검증, 실패 안내문 포함 크기 축소·파일 밖 시작 위치 cursor 미발급 검증 [FO-248] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
| 2026.12.21 | 최진혁 | 경험 정리 지침 추가로 빠듯한 입력 한도 테스트의 한도를 25000으로 조정 [FO-252] |
"""

import asyncio
import json
from contextlib import asynccontextmanager
from dataclasses import replace
from uuid import uuid4

import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.agent.context import (
    AttachmentReference,
    ContextRequest,
    CurrentActivity,
)
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import DraftState
from features.experience_agent.config import AgentExecutionSettings
from features.experience_agent.integrations.files.catalog import ActivityFilePage, FileAccessError
from features.experience_agent.integrations.files.download import AttachmentDownloadError
from features.experience_agent.integrations.files.reader import FileReader
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.file_lookup.tool import (
    MAX_CALLS_PER_REQUEST,
    SEARCH_EXCERPT_NOTICE,
    FileLookupTool,
)
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)
from tests.test_features.test_experience_agent.test_integrations.test_files.test_file_extraction_flow import (
    pdf_bytes,
)
from tests.test_features.test_experience_agent.test_integrations.test_files.test_file_extraction_flow import (
    setup as flow_setup,
)
from tests.test_features.test_experience_agent.test_integrations.test_files.test_file_reader import (
    page_runner,
)

setup = flow_setup


class Catalog:
    """활동 200에 파일 하나만 있는 첨부 목록 대역."""

    def __init__(self, file):
        self.file = file

    async def latest_request_id(self, *, user_id, activity_id, attachment_id):
        if activity_id != 200 or attachment_id != self.file.attachment_id:
            raise FileAccessError("file_not_found")
        return self.file.request_id

    async def search_activity_files(self, *, user_id, activity_id, query, limit, offset):
        return ActivityFilePage(files=(self.file,), next_offset=None)


def build(make, texts, *, read_chars=8000, summarize=None):
    flow, catalog, downloader = make(
        "application/pdf", pdf_bytes(len(texts)), runner=page_runner(texts)
    )
    reader = FileReader(flow=flow, repository=flow._repository, read_chars=read_chars)
    tool = FileLookupTool(
        catalog=Catalog(catalog.file), reader=reader, retry_delay=0, summarize=summarize
    )
    return ToolRegistry({"file_lookup": tool}), catalog.file, downloader


def context(user_id, file, *, counts=None):
    request = ContextRequest(
        user_id=str(user_id),
        session_id=uuid4(),
        activity_id="200",
        request_id=uuid4(),
        message_id=1,
        user_message="보고서로 정리해줘",
        attachments=(AttachmentReference(filename="자료", attachment_id=file.attachment_id),),
    )
    return ToolExecutionContext(
        request=request,
        activity=CurrentActivity(
            user_id=str(user_id), activity_id="200", name="인턴", activity_version=1, map_version=1
        ),
        tool_call_id="call",
        sources=(),
        draft=DraftState(),
        call_counts=counts or {},
    )


@pytest.mark.asyncio
async def test_search_lists_files_of_current_activity_only(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["본문"])
    ctx = context(user_id, file)
    result = await registry.execute("file_lookup", {"action": "search"}, ctx)
    [item] = result.data["files"]
    assert item["file_id"] == str(file.attachment_id)
    assert item["request_id"] == str(file.request_id)
    assert item["attached_this_turn"] is True and item["readable"] is True
    for args, code in [
        ({"action": "search", "activity_id": "999"}, "activity_mismatch"),
        ({"action": "search", "cursor": "abc"}, "invalid_cursor"),
    ]:
        with pytest.raises(ToolDispatchError) as error:
            await registry.execute("file_lookup", args, ctx)
        assert error.value.code == code


@pytest.mark.asyncio
async def test_read_registers_sources_and_continues_with_cursor(setup, user_id):
    make, _, _, _ = setup
    registry, file, downloader = build(make, ["가" * 60, "나" * 60, "다" * 30], read_chars=100)
    ctx = context(user_id, file)
    args = {"action": "read", "file_id": str(file.attachment_id)}
    first = await registry.execute("file_lookup", args, ctx)
    data = first.data
    assert data["read_range"] == "원본 1쪽 (전체 3쪽)"
    assert data["next_cursor"].startswith("2:0@") and data["reached_end"] is False
    [source] = first.sources
    assert source.kind == "file" and source.text == "가" * 60
    assert source.location["location"] == "원본 1쪽"
    assert data["passages"][0]["source_id"] == source.source_id
    # 원문은 근거에만 넣어 같은 내용을 두 번 보내지 않는다.
    assert "가" * 60 not in json.dumps(data, ensure_ascii=False)

    rest = await registry.execute("file_lookup", {**args, "cursor": data["next_cursor"]}, ctx)
    assert [s.text for s in rest.sources] == ["나" * 60, "다" * 30]
    assert rest.data["reached_end"] is True and rest.data["next_cursor"] is None
    again = await registry.execute("file_lookup", args, ctx)
    # 같은 위치를 다시 읽으면 같은 근거 식별값과 원문이 된다.
    assert again.sources == first.sources
    assert downloader.calls == 1


@pytest.mark.asyncio
async def test_read_ranges_and_invalid_positions(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["1쪽", "2쪽", "3쪽", "4쪽"])
    ctx = context(user_id, file)
    base = {"action": "read", "file_id": str(file.attachment_id)}
    middle = await registry.execute("file_lookup", {**base, "page_start": 2, "page_end": 3}, ctx)
    assert [s.text for s in middle.sources] == ["2쪽", "3쪽"]
    tail = await registry.execute("file_lookup", {**base, "page_start": 3}, ctx)
    assert [s.text for s in tail.sources] == ["3쪽", "4쪽"]
    out = await registry.execute("file_lookup", {**base, "page_start": 9}, ctx)
    assert out.data["error_code"] == "position_out_of_range" and out.sources == ()
    for args, code in [
        ({**base, "cursor": "2:0", "page_start": 1}, "invalid_position"),
        ({**base, "cursor": "다음"}, "invalid_cursor"),
        ({**base, "cursor": "0:0"}, "invalid_cursor"),
        ({**base, "page_start": 1, "unit_start": 1}, "invalid_tool_input"),
    ]:
        with pytest.raises(ToolDispatchError) as error:
            await registry.execute("file_lookup", args, ctx)
        assert error.value.code == code


@pytest.mark.asyncio
async def test_search_content_splits_terms_by_comma_and_returns_raw_context(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["서론", "결제  오류를 고치고\n환불 절차를 바꿨습니다."])
    ctx = context(user_id, file)
    result = await registry.execute(
        "file_lookup",
        {
            "action": "search_content",
            "file_id": str(file.attachment_id),
            "query": "결제 오류, 환불",
        },
        ctx,
    )
    assert result.data["matched_terms"] == ["결제 오류", "환불"]
    [hit] = result.data["hits"]
    assert hit["location"] == "원본 2쪽"
    # 근거에는 공백·줄바꿈을 바꾸지 않은 원문을 넣는다.
    assert result.sources[0].text == "결제  오류를 고치고\n환불 절차를 바꿨습니다."
    # 조각만으로 답하지 않도록 그 위치를 다시 읽으라고 안내한다.
    assert result.data["notices"][-1] == SEARCH_EXCERPT_NOTICE
    none = await registry.execute(
        "file_lookup",
        {"action": "search_content", "file_id": str(file.attachment_id), "query": "없는말"},
        ctx,
    )
    assert none.data["hits"] == [] and SEARCH_EXCERPT_NOTICE not in none.data["notices"]


@pytest.mark.asyncio
async def test_unknown_file_and_call_limit(setup, user_id):
    make, _, _, _ = setup
    registry, file, downloader = build(make, ["본문"])
    ctx = context(user_id, file)
    missing = await registry.execute(
        "file_lookup", {"action": "read", "file_id": str(uuid4())}, ctx
    )
    assert missing.data["error_code"] == "file_not_found" and missing.sources == ()
    # 잘못된 ID로 멈추지 않도록 올바른 파일 ID를 함께 준다.
    assert [f["file_id"] for f in missing.data["available_files"]] == [str(file.attachment_id)]
    limited = context(user_id, file, counts={"file_lookup": MAX_CALLS_PER_REQUEST})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "file_lookup", {"action": "read", "file_id": str(file.attachment_id)}, limited
        )
    assert error.value.code == "lookup_limit_reached"
    assert downloader.calls == 0


def flaky_download(downloader, failures):
    """앞의 failures번은 네트워크 오류를 내고 이후에는 정상으로 받는다."""
    original = downloader.download
    attempts = []

    @asynccontextmanager
    async def download(**kwargs):
        attempts.append(1)
        if len(attempts) <= failures:
            raise AttachmentDownloadError("network_error")
        async with original(**kwargs) as value:
            yield value

    downloader.download = download
    return attempts


@pytest.mark.asyncio
async def test_temporary_failure_is_retried_once(setup, user_id):
    make, _, _, _ = setup
    registry, file, downloader = build(make, ["본문"])
    ctx = context(user_id, file)
    args = {"action": "read", "file_id": str(file.attachment_id)}
    attempts = flaky_download(downloader, failures=1)
    result = await registry.execute("file_lookup", args, ctx)
    assert result.data["status"] == "completed" and len(attempts) == 2


@pytest.mark.asyncio
async def test_repeated_temporary_failure_stops_after_one_retry(setup, user_id):
    make, _, _, _ = setup
    registry, file, downloader = build(make, ["본문"])
    attempts = flaky_download(downloader, failures=5)
    result = await registry.execute(
        "file_lookup",
        {"action": "read", "file_id": str(file.attachment_id)},
        context(user_id, file),
    )
    assert (result.data["error_code"], result.data["retryable"]) == ("network_error", True)
    assert "잠시 뒤" in result.data["notices"][0]
    assert len(attempts) == 2


@pytest.mark.asyncio
async def test_runtime_reads_file_and_keeps_sources(setup, open_saver, repo, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["인턴 보고서 1쪽", "결제 오류를 90% 줄였습니다."])
    handler = registry._handlers["file_lookup"]
    seen_counts = []

    async def recording(arguments, ctx):
        seen_counts.append(dict(ctx.call_counts))
        return await handler(arguments, ctx)

    file_id = str(file.attachment_id)
    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "s", "name": "file_lookup", "args": {"action": "search"}}],
            ),
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "r",
                        "name": "file_lookup",
                        "args": {"action": "read", "file_id": file_id},
                    }
                ],
            ),
            AIMessage(content="원본 2쪽에 따르면 결제 오류를 90% 줄였어요."),
        ]
    )
    turn = await new_turn(repo, user_id, "보고서 성과 알려줘")
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": recording}),
        )
        result = await runtime.run(turn)
    assert result.status == "completed"
    assert seen_counts == [{}, {"file_lookup": 1}]
    texts = sorted(s.text for s in result.state.sources if s.kind == "file")
    assert texts == ["결제 오류를 90% 줄였습니다.", "인턴 보고서 1쪽"]
    assert "file_lookup" in [s["function"]["name"] for s in model.schemas]


@pytest.mark.asyncio
async def test_range_read_is_not_reported_as_file_end(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["1쪽", "2쪽", "3쪽"])
    ctx = context(user_id, file)
    base = {"action": "read", "file_id": str(file.attachment_id)}
    part = await registry.execute("file_lookup", {**base, "page_start": 1, "page_end": 2}, ctx)
    assert part.data["next_cursor"] is None and part.data["reached_end"] is False
    assert any("나머지는 읽지 않았습니다" in n for n in part.data["notices"])
    last = await registry.execute("file_lookup", {**base, "page_start": 2, "page_end": 9}, ctx)
    assert last.data["reached_end"] is True


@pytest.mark.asyncio
async def test_input_errors_name_the_field_without_echoing_values():
    registry = ToolRegistry({"file_lookup": lambda arguments, ctx: None})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "file_lookup", {"action": "read", "file_id": "CVPilot.pdf", "search_content": ""}, None
        )
    message = error.value.message
    assert "file_id: UUID 형식이어야 합니다" in message
    assert "search_content: 허용되지 않는 항목입니다" in message
    assert "CVPilot" not in message


DENSE_PAGE = "가나다라마바사아자차카타파하 " * 100  # 한국어 약 1,500자


async def run_reads(make, open_saver, repo, user_id, pages, settings, calls):
    registry, file, _ = build(make, [DENSE_PAGE] * pages, read_chars=3000)
    file_id = str(file.attachment_id)
    scripted = [
        AIMessage(
            content="",
            tool_calls=[
                {"id": f"r{n}", "name": "file_lookup", "args": {"file_id": file_id, **args}}
            ],
        )
        for n, args in enumerate(calls)
    ]
    model = ScriptedModel([*scripted, AIMessage(content="확인한 범위로 답합니다.")])
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=registry,
            settings=settings,
        ).run(await new_turn(repo, user_id, "전체 요약해줘"))
    outputs = [
        json.loads(m["data"]["content"])["data"]
        for m in result.state.tool_messages
        if m["type"] == "tool"
    ]
    return result, outputs


def read_chars(output):
    return sum(p["end_offset"] - p["start_offset"] for p in output["passages"])


@pytest.mark.asyncio
async def test_whole_file_is_read_in_one_call_when_it_fits(setup, open_saver, repo, user_id):
    make, _, _, _ = setup
    result, [output] = await run_reads(
        make, open_saver, repo, user_id, 6, AgentExecutionSettings(), [{"action": "read"}]
    )
    # 기본 한 번 읽기 양(3,000자)보다 커도 입력 한도에 들어가면 한 번에 끝까지 읽는다.
    assert result.status == "completed"
    assert read_chars(output) == len(DENSE_PAGE) * 6
    assert output["reached_end"] is True and output["next_cursor"] is None
    assert output["read_range"] == "원본 1~6쪽 (전체 6쪽)"


@pytest.mark.asyncio
async def test_dense_file_reads_within_input_limit_instead_of_failing(
    setup, open_saver, repo, user_id
):
    make, _, _, _ = setup
    result, (first, second) = await run_reads(
        make,
        open_saver,
        repo,
        user_id,
        6,
        # 고정 지침이 늘어도 첫 읽기는 일부, 두 번째는 입력 한도 도달이 되도록 여유를 둔다.
        AgentExecutionSettings(context_tokens=27000, output_tokens=1000),
        [{"action": "read"}, {"action": "read", "page_start": 4}],
    )
    # 예전에는 첫 읽기에서 context_budget_exceeded로 요청 전체가 실패했다.
    assert result.status == "completed"
    assert 0 < read_chars(first) < len(DENSE_PAGE) * 6
    assert first["next_cursor"] and first["reached_end"] is False
    assert second["error_code"] == "context_full" and second["next_cursor"].startswith("4:0@")
    assert "전체를 읽었다고 하지 마세요" in second["notices"][0]


@pytest.mark.asyncio
async def test_result_too_large_shrinks_then_reports_context_full(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, [DENSE_PAGE] * 2, read_chars=3000)
    ctx = context(user_id, file)
    base = {"action": "read", "file_id": str(file.attachment_id)}

    def chars(result):
        return sum(len(s.text) for s in result.sources)

    def under(limit):
        return lambda result, keep=0.0: chars(result) <= limit

    whole = await registry.execute("file_lookup", base, replace(ctx, fits=under(10**6)))
    assert chars(whole) == len(DENSE_PAGE) * 2 and whole.data["reached_end"] is True
    shrunk = await registry.execute("file_lookup", base, replace(ctx, fits=under(1000)))
    # 들어가는 가장 큰 양에 가깝게 읽는다.
    assert 800 <= chars(shrunk) <= 1000
    assert "next_cursor로 이어 읽으세요" in shrunk.data["notices"][0]
    full = await registry.execute(
        "file_lookup", base, replace(ctx, fits=lambda result, keep=0.0: not result.sources)
    )
    assert full.data["error_code"] == "context_full" and full.sources == ()
    hits = await registry.execute(
        "file_lookup",
        {"action": "search_content", "file_id": str(file.attachment_id), "query": "가나다"},
        replace(ctx, fits=lambda result, keep=0.0: len(result.sources) <= 2),
    )
    assert 0 < len(hits.sources) <= 2


@pytest.mark.asyncio
async def test_waits_for_extraction_running_in_another_request():
    tool = FileLookupTool(catalog=None, reader=None, wait_limit=1, poll_interval=0.01)
    statuses = iter(["in_progress", "in_progress", "completed"])

    class Result:
        def __init__(self, status):
            self.status, self.retryable = status, status == "in_progress"

    async def call():
        return Result(next(statuses))

    assert (await tool._retrying(call)).status == "completed"
    stuck = FileLookupTool(catalog=None, reader=None, wait_limit=0.03, poll_interval=0.01)

    async def always():
        return Result("in_progress")

    # 기다려도 끝나지 않으면 일시 오류 재시도 없이 in_progress를 그대로 알린다.
    assert (await stuck._retrying(always)).status == "in_progress"


@pytest.mark.asyncio
async def test_search_cursor_rejects_values_too_large_for_db(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["1쪽"])
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "file_lookup",
            {"action": "search", "cursor": "99999999999999999999"},
            context(user_id, file),
        )
    assert error.value.code == "invalid_cursor"


class FakeSummarizer:
    """조각마다 받은 원문 길이와 첫 위치만 돌려주는 요약 대역."""

    def __init__(self, *, fail=False):
        self.chunks, self.fail = [], fail

    async def __call__(self, request, chunk):
        self.chunks.append(chunk)
        if self.fail:
            raise RuntimeError("요약 모델 오류")
        return f"요약 {len(self.chunks)} [{chunk.splitlines()[0].removeprefix('### ')}]"


def small_window(result, keep=0.0):
    """원문은 1,000자까지, 요약은 2개까지만 들어가는 입력 한도."""
    return sum(len(s.text) for s in result.sources) <= 1000 and (
        len(result.data.get("summaries", [])) <= 2
    )


@pytest.mark.asyncio
async def test_file_that_does_not_fit_is_split_and_summarized(setup, user_id):
    make, _, _, _ = setup
    summarizer = FakeSummarizer()
    registry, file, _ = build(make, [DENSE_PAGE] * 26, summarize=summarizer)
    ctx = replace(context(user_id, file), fits=lambda result, keep=0.0: not result.sources)
    output = await registry.execute(
        "file_lookup", {"action": "read", "file_id": str(file.attachment_id)}, ctx
    )
    data = output.data
    # 약 39,000자 → 20,000자 조각 2개. 원문을 자르거나 버리지 않고 끝까지 요약한다.
    assert data["mode"] == "summary" and data["reached_end"] is True
    assert data["read_range"] == "원본 1~26쪽 (전체 26쪽)"
    assert [s["summary"] for s in data["summaries"]] == ["요약 1 [원본 1쪽]", "요약 2 [원본 14쪽]"]
    assert sum(chunk.count(DENSE_PAGE) for chunk in summarizer.chunks) == 26
    # 요약은 원문 근거가 아니므로 근거로 등록하지 않고 다시 읽도록 안내한다.
    assert output.sources == () and "다시 읽어 근거로" in data["notices"][0]


@pytest.mark.asyncio
async def test_summaries_that_do_not_fit_continue_with_cursor(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, [DENSE_PAGE] * 40, summarize=FakeSummarizer())
    ctx = replace(context(user_id, file), fits=small_window)
    data = (
        await registry.execute(
            "file_lookup", {"action": "read", "file_id": str(file.attachment_id)}, ctx
        )
    ).data
    assert data["mode"] == "summary" and len(data["summaries"]) == 2
    assert data["reached_end"] is False and data["next_cursor"].startswith("27:0@")
    assert "아직 요약하지 않은 범위" in data["notices"][-1]


@pytest.mark.asyncio
async def test_summary_failure_falls_back_to_original_text(setup, user_id):
    make, _, _, _ = setup
    registry, file, _ = build(make, [DENSE_PAGE] * 4, summarize=FakeSummarizer(fail=True))
    ctx = replace(context(user_id, file), fits=small_window)
    output = await registry.execute(
        "file_lookup", {"action": "read", "file_id": str(file.attachment_id)}, ctx
    )
    assert output.data["mode"] == "original" and 0 < len(output.sources)
    assert output.data["next_cursor"] and "요약에 실패" in output.data["notices"][-1]


@pytest.mark.asyncio
async def test_explicit_range_is_not_summarized(setup, user_id):
    make, _, _, _ = setup
    summarizer = FakeSummarizer()
    registry, file, _ = build(make, [DENSE_PAGE] * 4, summarize=summarizer)
    ctx = replace(context(user_id, file), fits=small_window)
    output = await registry.execute(
        "file_lookup",
        {"action": "read", "file_id": str(file.attachment_id), "page_start": 1, "page_end": 4},
        ctx,
    )
    # 쪽 범위를 지정한 읽기는 원문 근거가 필요하므로 요약하지 않는다.
    assert output.data["mode"] == "original" and summarizer.chunks == []


@pytest.mark.asyncio
async def test_runtime_completes_with_summary_when_file_is_too_large(
    setup, open_saver, repo, user_id
):
    make, _, _, _ = setup
    registry, file, _ = build(make, [DENSE_PAGE] * 30, summarize=FakeSummarizer())
    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "r",
                        "name": "file_lookup",
                        "args": {"action": "read", "file_id": str(file.attachment_id)},
                    }
                ],
            ),
            AIMessage(content="전체 30쪽을 요약했어요."),
        ]
    )
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=registry,
            settings=AgentExecutionSettings(context_tokens=27000, output_tokens=1000),
        ).run(await new_turn(repo, user_id, "전체 요약해줘"))
    assert result.status == "completed"
    [message] = [m for m in result.state.tool_messages if m["type"] == "tool"]
    data = json.loads(message["data"]["content"])["data"]
    assert data["mode"] == "summary" and data["reached_end"] is True


class BrokenCatalog:
    async def search_activity_files(self, **kwargs):
        raise RuntimeError("DB 오류")


def runtime_info(model):
    """모델이 처음 받은 서버 실행 정보."""
    text = str(model.calls[0][1].content)
    return json.loads(text.split("\n", 1)[1])


@pytest.mark.parametrize("case", ["listed", "no_file_lookup", "catalog_error"])
@pytest.mark.asyncio
async def test_activity_files_are_given_to_model_up_front(setup, open_saver, repo, user_id, case):
    make, _, _, _ = setup
    registry, file, _ = build(make, ["1쪽"])
    tools = ToolRegistry() if case == "no_file_lookup" else registry
    catalog = BrokenCatalog() if case == "catalog_error" else Catalog(file)
    model = ScriptedModel([AIMessage(content="첨부 목록을 확인했어요.")])
    async with open_saver() as (_, saver):
        result = await AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=tools,
            file_catalog=catalog,
        ).run(await new_turn(repo, user_id, "어제 올린 파일로 정리해줘"))
    assert result.status == "completed"
    info = runtime_info(model)
    if case == "no_file_lookup":
        # 파일을 읽을 도구가 없으면 목록도 넣지 않는다.
        assert "activity_files" not in info
    elif case == "catalog_error":
        # 목록 조회가 실패해도 요청은 진행하고, search로 다시 찾도록 상태만 알린다.
        assert info["activity_files"] == {"status": "unavailable", "files": []}
    else:
        listed = info["activity_files"]
        assert listed["status"] == "ok" and listed["more_files"] is False
        [entry] = listed["files"]
        assert entry["file_id"] == str(file.attachment_id)
        assert entry["attached_this_turn"] is False and entry["readable"] is True
        # 목록에는 파일 정보만 있고 원문은 넣지 않는다.
        assert "1쪽" not in json.dumps(listed, ensure_ascii=False)


@pytest.mark.asyncio
async def test_range_read_cursor_preserves_end_unit_and_context_full(setup, user_id):
    """범위 읽기가 중간에 끊겨도 next_cursor가 종료 위치를 보존해 같은 범위만 이어 읽는다."""
    make, _, _, _ = setup
    registry, file, _ = build(make, ["1쪽", "가" * 80, "나" * 40, "4쪽"], read_chars=50)
    ctx = context(user_id, file)
    base = {"action": "read", "file_id": str(file.attachment_id)}

    first = await registry.execute("file_lookup", {**base, "page_start": 2, "page_end": 3}, ctx)
    assert first.data["next_cursor"].startswith("2:50:3@")
    assert first.data["reached_end"] is False
    assert [s.text for s in first.sources] == ["가" * 50]

    collected = [s.text for s in first.sources]
    cursor = first.data["next_cursor"]
    while cursor is not None:
        step = await registry.execute("file_lookup", {**base, "cursor": cursor}, ctx)
        collected.extend(s.text for s in step.sources)
        cursor = step.data["next_cursor"]
        if cursor is None:
            assert step.data["reached_end"] is False
            assert any("나머지는 읽지 않았습니다" in n for n in step.data["notices"])
    assert "".join(collected) == "가" * 80 + "나" * 40
    assert "4쪽" not in "".join(collected)

    # context_full도 범위 종료 위치를 보존한다.
    full = await registry.execute(
        "file_lookup",
        {**base, "page_start": 2, "page_end": 3},
        replace(ctx, fits=lambda result, keep=0.0: not result.sources),
    )
    assert full.data["error_code"] == "context_full"
    assert full.data["next_cursor"].startswith("2:0:3@")

    # 종료 위치가 시작 위치보다 작은 cursor는 거부한다.
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute("file_lookup", {**base, "cursor": "3:0:2"}, ctx)
    assert error.value.code == "invalid_cursor"


@pytest.mark.asyncio
async def test_summary_failure_cancels_remaining_summary_tasks(setup, user_id):
    """요약 조각 하나가 실패하면 남은 요약 작업을 취소하고 정리가 끝난 뒤 원문으로 전환한다."""
    make, _, _, _ = setup
    cancelled = 0
    finished_after_return = False
    started = asyncio.Event()

    async def slow_or_fail(request: str, chunk: str) -> str:
        nonlocal cancelled, finished_after_return
        if "원본 1쪽" in chunk:
            await started.wait()
            raise RuntimeError("첫 조각 요약 실패")
        started.set()
        try:
            await asyncio.sleep(10)
            finished_after_return = True
            return "완료"
        except asyncio.CancelledError:
            cancelled += 1
            raise

    registry, file, _ = build(make, [DENSE_PAGE] * 26, summarize=slow_or_fail)
    ctx = replace(context(user_id, file), fits=small_window)
    output = await registry.execute(
        "file_lookup", {"action": "read", "file_id": str(file.attachment_id)}, ctx
    )
    assert output.data["mode"] == "original"
    assert cancelled == 1
    assert finished_after_return is False


@pytest.mark.asyncio
async def test_cursor_rejects_mismatched_extraction_id(setup, user_id):
    """추출 버전(extraction_id)이 바뀐 cursor로 이어 읽으면 처음부터 다시 읽도록 안내한다."""
    make, _, _, _ = setup
    registry, file, _ = build(make, ["1쪽", "2쪽"], read_chars=50)
    ctx = context(user_id, file)
    stale_cursor = f"2:0@{uuid4()}"
    output = await registry.execute(
        "file_lookup",
        {"action": "read", "file_id": str(file.attachment_id), "cursor": stale_cursor},
        ctx,
    )
    assert output.data["error_code"] == "extraction_changed"
    assert "처음부터 다시 읽으세요" in output.data["notices"][0]


@pytest.mark.asyncio
async def test_search_empty_followup_page_distinguishes_from_no_attachments(setup, user_id):
    """offset > 0인 빈 후속 페이지는 첨부가 없는 활동이라고 안내하지 않는다."""
    make, _, _, _ = setup
    flow, catalog, _ = make("application/pdf", pdf_bytes(1), runner=page_runner(["본문"]))

    class PagedCatalog(Catalog):
        async def search_activity_files(self, *, user_id, activity_id, query, limit, offset):
            if offset > 0:
                return ActivityFilePage(files=(), next_offset=None)
            return ActivityFilePage(files=(self.file,), next_offset=1)

    reader = FileReader(flow=flow, repository=flow._repository)
    registry = ToolRegistry(
        {"file_lookup": FileLookupTool(catalog=PagedCatalog(catalog.file), reader=reader)}
    )
    ctx = context(user_id, catalog.file)
    page2 = await registry.execute("file_lookup", {"action": "search", "cursor": "10"}, ctx)
    assert page2.data["files"] == []
    assert "첨부된 파일이 없습니다" not in page2.data["notices"][0]
    assert "지정한 위치 이후" in page2.data["notices"][0]


@pytest.mark.asyncio
async def test_retrying_wait_limit_includes_call_duration():
    """추출 중 대기 한도는 sleep뿐 아니라 확인 호출 시간까지 포함한 단조 시계로 제한한다."""
    import time

    tool = FileLookupTool(catalog=None, reader=None, wait_limit=0.06, poll_interval=0.02)
    calls = 0

    class Result:
        status = "in_progress"
        retryable = True

    async def slow_call():
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.03)
        return Result()

    started = time.monotonic()
    res = await tool._retrying(slow_call)
    elapsed = time.monotonic() - started
    assert res.status == "in_progress"
    assert elapsed < 0.2
    assert calls <= 3


@pytest.mark.asyncio
async def test_min_read_chars_checked_directly_and_summary_notice_counted_in_budget(setup, user_id):
    """300자 구간에 200자 한도면 200자를 읽고, 요약 실패 안내도 입력 예산에 포함해 검사한다."""
    from features.experience_agent.integrations.files.reader import MORE_NOTICE

    make, _, _, _ = setup
    registry, file, _ = build(make, ["가" * 300], read_chars=3000)
    ctx = context(user_id, file)
    base = {"action": "read", "file_id": str(file.attachment_id)}

    def exact_budget(result, keep=0.0):
        notice_len = sum(len(n) for n in result.data.get("notices", []))
        return sum(len(s.text) for s in result.sources) + notice_len <= 200 + len(MORE_NOTICE)

    # 대조군(요약 실패 안내 없음): 200자 + MORE_NOTICE가 한도에 맞아 200자를 반환한다.
    fitted = await registry.execute("file_lookup", base, replace(ctx, fits=exact_budget))
    assert sum(len(s.text) for s in fitted.sources) == 200

    # 요약 실패 시 추가되는 안내 문구까지 합쳐 같은 한도를 넘으면 context_full을 반환한다.
    registry_sum, file_sum, _ = build(make, ["가" * 300], summarize=FakeSummarizer(fail=True))
    ctx_sum = context(user_id, file_sum)
    full = await registry_sum.execute(
        "file_lookup",
        {"action": "read", "file_id": str(file_sum.attachment_id)},
        replace(ctx_sum, fits=exact_budget),
    )
    assert full.data["error_code"] == "context_full"


@pytest.mark.asyncio
async def test_large_page_end_is_clamped_in_cursor_and_context_full(setup, user_id):
    """10자리 page_end를 요청해도 실제 파일 끝으로 제한해 다시 읽을 수 있는 cursor를 발급한다."""
    make, _, _, _ = setup
    registry, file, _ = build(make, ["가" * 80, "나" * 40], read_chars=50)
    ctx = context(user_id, file)
    base = {"action": "read", "file_id": str(file.attachment_id)}
    first = await registry.execute(
        "file_lookup", {**base, "page_start": 1, "page_end": 1_000_000_000}, ctx
    )
    assert first.data["next_cursor"].startswith("1:50:2@")
    second = await registry.execute(
        "file_lookup", {**base, "cursor": first.data["next_cursor"]}, ctx
    )
    assert second.data["status"] == "completed"

    full = await registry.execute(
        "file_lookup",
        {**base, "page_start": 1, "page_end": 1_000_000_000},
        replace(ctx, fits=lambda result, keep=0.0: not result.sources),
    )
    assert full.data["error_code"] == "context_full"
    assert full.data["next_cursor"].startswith("1:0:2@")


@pytest.mark.asyncio
async def test_retrying_wait_deadline_does_not_cancel_self_started_extraction():
    """다른 요청이 끝난 뒤 자체 추출을 시작하면 대기 기한으로 그 추출을 취소하지 않는다."""
    tool = FileLookupTool(catalog=None, reader=None, wait_limit=0.05, poll_interval=0.01)
    call_count = 0
    busy_checks = 0

    class Result:
        def __init__(self, status):
            self.status, self.retryable = status, status == "in_progress"

    async def still_in_progress():
        nonlocal busy_checks
        busy_checks += 1
        return busy_checks < 2

    async def call():
        nonlocal call_count
        call_count += 1
        if call_count == 1:
            return Result("in_progress")
        # 대기 기한(0.05s)보다 오래 걸리는 자체 추출이 취소되지 않고 완료돼야 한다.
        await asyncio.sleep(0.08)
        return Result("completed")

    result = await tool._retrying(call, still_in_progress=still_in_progress)
    assert result.status == "completed" and call_count == 2 and busy_checks == 2


@pytest.mark.asyncio
async def test_graph_enforces_final_tool_message_budget_before_checkpoint(
    setup, open_saver, repo, user_id
):
    """도구 결과가 실제 입력 한도를 넘기면 체크포인트에 저장하기 전에 예산 오류로 차단한다."""
    from features.experience_agent.agent.checkpoint import checkpoint_config
    from features.experience_agent.tools.contracts import ToolResult

    async def huge_tool(arguments, ctx):
        return ToolResult(data={"payload": "가" * 10000})

    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "t1", "name": "file_lookup", "args": {"action": "search"}}],
            ),
            AIMessage(content="도달하면 안 됨"),
        ]
    )
    turn = await new_turn(repo, user_id, "첨부 확인해줘")
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=ToolRegistry({"file_lookup": huge_tool}),
            settings=AgentExecutionSettings(context_tokens=27000, output_tokens=1000),
        )
        result = await runtime.run(turn)
        saved = await saver.aget_tuple(checkpoint_config(turn))
    assert result.status == "failed" and result.code == "context_budget_exceeded"
    assert len(model.calls) == 1
    assert saved is not None
    # 한도를 초과한 도구 결과 메시지는 체크포인트에 기록되지 않아야 한다.
    assert [
        m for m in saved.checkpoint["channel_values"]["tool_messages"] if m["type"] == "tool"
    ] == []


@pytest.mark.asyncio
async def test_failed_only_result_trims_failed_locations_to_fit(setup, user_id):
    """원문 없이 실패 위치만 많은 결과도 한도에 맞게 목록을 줄이고 생략 수를 알린다."""
    make, _, _, _ = setup
    registry, file, _ = build(make, ["본문", *[None] * 12])
    ctx = context(user_id, file)
    arguments = {"action": "read", "file_id": str(file.attachment_id), "page_start": 2}

    small = await registry.execute("file_lookup", arguments, ctx)
    assert (
        len(small.data["failed_locations"]) == 12 and "failed_locations_omitted" not in small.data
    )
    full_size = len(json.dumps(small.data, ensure_ascii=False))

    def few(result, keep=0.0):
        # 목록뿐 아니라 실패 위치를 나열한 안내문까지 포함한 전체 크기로 판단한다.
        return len(json.dumps(result.data, ensure_ascii=False)) <= full_size // 2

    result = await registry.execute("file_lookup", arguments, replace(ctx, fits=few))
    assert result.sources == () and result.data.get("error_code") != "context_full"
    kept = result.data["failed_locations"]
    assert kept and kept[0]["location"] == "원본 2쪽"
    assert len(kept) < 12 and result.data["failed_locations_omitted"] == 12 - len(kept)
    assert not any(n.startswith("추출에 실패해 내용이 없는 위치") for n in result.data["notices"])
    assert "12곳" in result.data["notices"][-1] and "생략했습니다" in result.data["notices"][-1]


def test_context_full_has_no_cursor_for_start_outside_file():
    """파일 밖 시작 위치로는 이어 읽을 수 없으므로 cursor를 만들지 않는다."""
    from features.experience_agent.integrations.files.reader import FileInfo, Position
    from features.experience_agent.tools.file_lookup.tool import _context_full

    info = FileInfo(uuid4(), "자료.pdf", 2, None)
    assert _context_full(info, Position(3), 4).data["next_cursor"] is None
    inside = _context_full(info, Position(2), 1000).data["next_cursor"]
    assert inside and inside.startswith("2:0:2")
