"""프로그램 설명: 경험 정리에 파일 ID를 넣으면 파일 전체 원문을 근거로 쓰는지 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 파일 전체 읽기·읽지 못한 쪽·한도·접근 거절·추출 대기, 정리 도구 연결·읽지 못한 파일 건너뛰기·사용자가 말한 파일 이름 우선 검증 [FO-252] |

LLM은 후보 추출 대역을 사용한다. 파일 읽기는 FileReader 대역을 사용한다.
"""

from dataclasses import replace
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest

from features.experience_agent.agent.state import DraftState
from features.experience_agent.integrations.files.reader import (
    FileInfo,
    Passage,
    Position,
    ReadResult,
)
from features.experience_agent.storage.file_extraction import FailedUnit
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from features.experience_agent.tools.experience_organize.sources.file_sources import WholeFileLoader
from features.experience_agent.tools.experience_organize.tool import ExperienceOrganizeInput
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
    Recorder,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_planner import (
    ACTIVITY,
    MESSAGE,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selected_file_context import (
    REQUEST,
    FakeCatalog,
)

FILE_ID = UUID("11111111-1111-1111-1111-111111111111")
EXTRACTION = UUID("22222222-2222-2222-2222-222222222222")
PAGES = [
    "결제 오류를 해결했다. 검수 업무를 자동화했다.",
    "",
    "학생회에서 신입생 OT를 기획했다.",
    "만족도 4.5점을 받았다.",
]


class PageReader:
    """한 번에 한 쪽씩 돌려주는 파일 전체 읽기 대역."""

    def __init__(self, pages=PAGES, failed=(), busy=0):
        self.pages = pages
        self.failed = set(failed)
        self.busy = busy
        self.calls = []

    async def read_extracted_file(
        self, *, user_id, activity_id, attachment_id, request_id, start, max_chars
    ):
        self.calls.append((start, max_chars))
        info = FileInfo(
            attachment_id, "포트폴리오.pdf", len(self.pages), "original_page", EXTRACTION
        )
        if self.busy:
            self.busy -= 1
            return ReadResult("in_progress", info)
        unit = (start or Position(1)).unit_no
        following = Position(unit + 1) if unit < len(self.pages) else None
        if unit in self.failed:
            failed = (FailedUnit(unit, "original_page", "vlm_failed"),)
            return ReadResult("partial", info, next_position=following, failed_units=failed)
        text = self.pages[unit - 1]
        passage = Passage(unit, f"원본 {unit}쪽", text, 0, len(text), True)
        return ReadResult("completed", info, passages=(passage,), next_position=following)

    async def is_in_progress(self, **_):
        return False


def loader(reader, **options):
    return WholeFileLoader(
        catalog=FakeCatalog(), reader=reader, poll_interval=0, retry_delay=0, **options
    )


def context(sources=(MESSAGE,)):
    return ToolExecutionContext(
        request=REQUEST, activity=ACTIVITY, tool_call_id="call", sources=sources, draft=DraftState()
    )


@pytest.mark.asyncio
async def test_loader_reads_every_page_and_reports_unread_pages():
    loaded = await loader(PageReader(failed={4})).load(FILE_ID, context())
    # 빈 쪽은 근거가 아니고, 읽지 못한 쪽은 따로 알린다.
    assert [s.text for s in loaded.sources] == [PAGES[0], PAGES[2]]
    assert loaded.failed_units == (4,) and not loaded.truncated
    assert loaded.sources[0].source_id == f"file:{FILE_ID}:{EXTRACTION}:1:0-{len(PAGES[0])}"
    assert loaded.sources[0].location["file_id"] == str(FILE_ID)


@pytest.mark.asyncio
async def test_loader_stops_at_char_limit_and_marks_truncated():
    loaded = await loader(PageReader(), max_chars=len(PAGES[0])).load(FILE_ID, context())
    assert [s.text for s in loaded.sources] == [PAGES[0]] and loaded.truncated


@pytest.mark.asyncio
async def test_loader_waits_while_another_request_extracts():
    reader = PageReader(busy=2)
    loaded = await loader(reader).load(FILE_ID, context())
    assert len(loaded.sources) == 3 and len(reader.calls) == 2 + 4


@pytest.mark.asyncio
async def test_loader_rejects_file_outside_current_activity():
    files = WholeFileLoader(catalog=FakeCatalog("attachment_not_found"), reader=PageReader())
    with pytest.raises(ToolDispatchError) as error:
        await files.load(FILE_ID, context())
    assert error.value.code == "unknown_file"


@pytest.mark.asyncio
async def test_loader_rejects_file_without_readable_text():
    with pytest.raises(ToolDispatchError) as error:
        await loader(PageReader(pages=["", " "])).load(FILE_ID, context())
    assert error.value.code == "no_readable_content"


@pytest.mark.asyncio
async def test_organize_with_file_id_uses_whole_file_and_keeps_sources_for_selection():
    """사용자가 파일만 주고 정리를 요청하면 모델이 쪽을 나눠 읽지 않아도 후보를 고를 수 있다."""
    candidates = Candidates("결제 오류를 해결했다", "검수 업무를 자동화했다")
    handle = build_organize_handler(Recorder(), candidates, files=loader(PageReader(failed={4})))
    registry = ToolRegistry({"experience_organize": handle})
    result = await registry.execute(
        "experience_organize",
        {"instruction": "정리해줘", "source_refs": [str(FILE_ID).upper()]},
        context(),
    )
    assert result.data["status"] == "selection_required"
    # 선택 뒤 이어 정리할 때 쓰도록 파일 원문은 상태에 남기고 모델 메시지에는 보내지 않는다.
    assert [s.text for s in result.sources] == [PAGES[0], PAGES[2]]
    assert result.sources_in_message is False
    assert any("일부 쪽(4)" in notice for notice in result.data["notices"])
    assert result.data["files"] == [{"file_id": str(FILE_ID), "filename": "포트폴리오.pdf"}]


@pytest.mark.asyncio
async def test_unknown_non_file_reference_is_still_rejected():
    handle = build_organize_handler(Recorder(), Candidates("x"), files=loader(PageReader()))
    registry = ToolRegistry({"experience_organize": handle})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "experience_organize",
            {"instruction": "정리해줘", "source_refs": [f"file:{uuid4()}:x:1:0-3"]},
            context(),
        )
    assert error.value.code == "unknown_source"


class EmptyFileLoader:
    """첫 파일은 읽고 두 번째 파일은 읽지 못하는 대역."""

    def __init__(self, good):
        self.good = good

    async def named_files(self, file_ids, ctx):
        return file_ids

    async def load(self, file_id, ctx):
        if file_id == FILE_ID:
            return await self.good.load(file_id, ctx)
        raise ToolDispatchError("no_readable_content", "파일에서 읽을 수 있는 내용이 없습니다.")


@pytest.mark.asyncio
async def test_unreadable_file_among_several_is_skipped_and_reported():
    other = uuid4()
    candidates = Candidates("결제 오류를 해결했다", "검수 업무를 자동화했다")
    handle = build_organize_handler(
        Recorder(), candidates, files=EmptyFileLoader(loader(PageReader()))
    )
    result = await handle(
        ExperienceOrganizeInput(instruction="정리해줘", source_refs=(str(FILE_ID), str(other))),
        context(),
    )
    assert result.data["status"] == "selection_required"
    assert any(str(other) in notice for notice in result.data["notices"])

    only_bad = build_organize_handler(
        Recorder(), candidates, files=EmptyFileLoader(loader(PageReader()))
    )
    with pytest.raises(ToolDispatchError) as error:
        await only_bad(
            ExperienceOrganizeInput(instruction="정리해줘", source_refs=(str(other),)), context()
        )
    assert error.value.code == "no_readable_content"


class NamedCatalog(FakeCatalog):
    """활동 첨부 목록: 포트폴리오.pdf(FILE_ID)와 빈 문서.pdf."""

    def __init__(self):
        super().__init__()
        self.other = uuid4()

    async def search_activity_files(self, *, user_id, activity_id, limit, query=None, offset=0):
        files = [
            SimpleNamespace(attachment_id=FILE_ID, filename="포트폴리오.pdf"),
            SimpleNamespace(attachment_id=self.other, filename="빈 문서.pdf"),
        ]
        return SimpleNamespace(files=files, next_offset=None)


def said(message):
    return replace(context(), request=REQUEST.model_copy(update={"user_message": message}))


@pytest.mark.asyncio
async def test_file_named_by_user_wins_over_wrong_model_file_id():
    """모델이 다른 파일 ID를 옮겨 적어도 사용자가 이름으로 말한 파일을 쓴다."""
    catalog = NamedCatalog()
    files = WholeFileLoader(catalog=catalog, reader=PageReader(), poll_interval=0, retry_delay=0)
    wrong = [str(catalog.other)]
    assert await files.named_files(wrong, said("포트폴리오.pdf로 정리해줘")) == [str(FILE_ID)]
    # 이름을 말하지 않았으면 모델이 고른 파일을 그대로 쓴다.
    assert await files.named_files(wrong, said("첨부한 파일 정리해줘")) == wrong


@pytest.mark.asyncio
async def test_named_files_excludes_contained_names_but_keeps_equal_and_separate_matches():
    short, long, duplicate, separate = (uuid4() for _ in range(4))

    class Catalog:
        async def search_activity_files(self, **kwargs):
            return SimpleNamespace(
                files=[
                    SimpleNamespace(attachment_id=short, filename="a.pdf"),
                    SimpleNamespace(attachment_id=long, filename="data.pdf"),
                    SimpleNamespace(attachment_id=duplicate, filename="data.pdf"),
                    SimpleNamespace(attachment_id=separate, filename="b.pdf"),
                ]
            )

    files = WholeFileLoader(catalog=Catalog(), reader=PageReader())
    assert await files.named_files([], said("data.pdf와 b.pdf")) == [
        str(long),
        str(duplicate),
        str(separate),
    ]
    assert await files.named_files([], said("data.pdf와 a.pdf")) == [
        str(short),
        str(long),
        str(duplicate),
    ]


@pytest.mark.asyncio
async def test_many_repeated_filenames_are_deduplicated():
    files = WholeFileLoader(catalog=NamedCatalog(), reader=PageReader())
    assert await files.named_files([], said("포트폴리오.pdf " * 4000)) == [str(FILE_ID)]
