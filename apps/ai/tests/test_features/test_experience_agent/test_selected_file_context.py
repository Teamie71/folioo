"""프로그램 설명: 선택 경험 이웃 파일 원문 추가 조회 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 앞뒤 쪽 추가 조회·다른 후보 경계·읽지 못한 쪽·접근/추출 변경·이어 읽기 연속성 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
"""

from uuid import UUID, uuid4

import pytest

from features.experience_agent.agent.context import ContextRequest
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.integrations.files.catalog import FileAccessError
from features.experience_agent.integrations.files.reader import (
    FileInfo,
    Passage,
    Position,
    ReadResult,
    _cut,
)
from features.experience_agent.storage.file_extraction import FailedUnit
from features.experience_agent.tools.experience_organize.contracts import (
    CandidateSourceSpan,
    ExperienceCandidate,
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.sources.file_context import (
    SelectedFileContextFetcher,
    UnreadUnit,
)
from features.experience_agent.tools.file_lookup.tool import _source

FILE_ID = UUID("11111111-1111-1111-1111-111111111111")
EXTRACTION = UUID("22222222-2222-2222-2222-222222222222")
PAGES = [
    "1쪽 시작. 회사 소개와 인턴 개요를 적었다.",
    "2쪽. 결제 오류를 분석해 원인을 찾았다. 로그를 모아 패턴을 정리했다.",
    "3쪽. 검수 업무를 자동화하는 스크립트를 만들었다",
    "4쪽. 그 결과 검수 시간을 하루 2시간 줄였다. 팀 전체가 같은 도구를 쓰게 됐다.",
    "5쪽 마지막. 인턴을 마치며 느낀 점.",
]


class FakeReader:
    """FileReader의 한 쪽 범위 읽기 동작(줄·띄어쓰기 경계 자르기 포함)을 흉내 낸다."""

    def __init__(self, pages=PAGES, failed=(), extraction=EXTRACTION):
        self.pages = list(pages)
        self.failed = set(failed)
        self.extraction = extraction
        self.calls = []

    async def read_extracted_range(
        self,
        *,
        user_id,
        activity_id,
        attachment_id,
        request_id,
        start_unit,
        end_unit,
        start_offset,
        max_chars,
    ):
        self.calls.append((start_unit, start_offset, max_chars))
        info = FileInfo(attachment_id, "회고.pdf", len(self.pages), "page", self.extraction)
        failed = tuple(FailedUnit(n, "page", "vlm_failed") for n in sorted(self.failed))
        if start_unit > len(self.pages):
            return ReadResult(
                "failed", info, failed_units=failed, error_code="position_out_of_range"
            )
        if start_unit in self.failed:
            return ReadResult("partial", info, failed_units=failed)
        text = self.pages[start_unit - 1]
        if start_offset > len(text):
            return ReadResult(
                "failed", info, failed_units=failed, error_code="position_out_of_range"
            )
        rest = text[start_offset:]
        if not rest:
            return ReadResult("completed", info, failed_units=failed)
        cut = _cut(rest, max_chars)
        end = start_offset + cut
        passage = Passage(
            start_unit, f"{start_unit}쪽", text[start_offset:end], start_offset, end, False
        )
        following = Position(start_unit, end) if end < len(text) else None
        return ReadResult(
            "completed", info, passages=(passage,), next_position=following, failed_units=failed
        )


class FakeCatalog:
    def __init__(self, error=None):
        self.error = error

    async def latest_request_id(self, *, user_id, activity_id, attachment_id):
        if self.error:
            raise FileAccessError(self.error)
        assert (user_id, activity_id, attachment_id) == (98, 20, FILE_ID)
        return uuid4()


REQUEST = ContextRequest(
    user_id="98",
    session_id=uuid4(),
    activity_id="20",
    request_id=uuid4(),
    message_id=1,
    user_message="정리해줘",
)


def page_source(unit, start=0, end=None):
    text = PAGES[unit - 1]
    end = len(text) if end is None else end
    info = FileInfo(FILE_ID, "회고.pdf", len(PAGES), "page", EXTRACTION)
    return _source(info, unit, "page", start, end, text[start:end])


def candidate(cid, source, start, end):
    return ExperienceCandidate(
        candidate_id=cid,
        summary=source.text[start:end],
        source_refs=(source.source_id,),
        source_spans=(
            CandidateSourceSpan(
                source_ref=source.source_id, start=start, end=end, quote=source.text[start:end]
            ),
        ),
    )


def setup(candidates, chosen):
    selection = ExperienceSelection(
        selection_id=uuid4(),
        user_id="98",
        session_id=REQUEST.session_id,
        activity_id="20",
        request_id=REQUEST.request_id,
        activity_version=3,
        candidates=tuple(candidates),
    )
    return selection, SelectionSubmission(selection_id=selection.selection_id, candidate_ids=chosen)


async def fetch(fetcher, selection, submission, sources, chosen, **kwargs):
    span = chosen.source_spans[0]
    return await fetcher.fetch(
        request=REQUEST,
        selection=selection,
        submission=submission,
        sources=sources,
        candidate_id=chosen.candidate_id,
        source_ref=span.source_ref,
        quote_start=span.start,
        quote_end=span.end,
        **kwargs,
    )


@pytest.mark.asyncio
async def test_reads_next_page_when_experience_runs_past_page_end():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await fetch(fetcher, selection, submission, (page3,), chosen, direction="after")
    assert result.status == "read"
    assert result.source.text == PAGES[3]
    assert result.source.location["unit_no"] == 4
    assert result.source.source_id == f"file:{FILE_ID}:{EXTRACTION}:4:0-{len(PAGES[3])}"
    assert result.next_position == (5, 0) and not result.blocked_by_other


@pytest.mark.asyncio
async def test_reads_tail_of_previous_page_for_before_direction():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 0, 10)
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await fetch(
        fetcher, selection, submission, (page3,), chosen, direction="before", max_chars=12
    )
    assert result.status == "read" and result.source.location["unit_no"] == 2
    assert result.source.text == PAGES[1][-12:]
    assert result.next_position == (2, len(PAGES[1]) - 12)


@pytest.mark.asyncio
async def test_stops_before_other_candidate_on_next_page():
    page3, page4 = page_source(3), page_source(4)
    chosen = candidate("auto", page3, 4, len(page3.text))
    start = PAGES[3].index("팀 전체")
    other = candidate("team", page4, start, start + 5)
    selection, submission = setup([chosen, other], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await fetch(fetcher, selection, submission, (page3, page4), chosen, direction="after")
    assert result.source.text == PAGES[3][:start] and "팀 전체" not in result.source.text
    assert result.blocked_by_other and result.next_position is None


@pytest.mark.asyncio
async def test_selected_together_candidate_also_stops_reading():
    page3, page4 = page_source(3), page_source(4)
    chosen = candidate("auto", page3, 4, len(page3.text))
    other = candidate("result", page4, 0, 5)
    selection, submission = setup([chosen, other], ("auto", "result"))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await fetch(fetcher, selection, submission, (page3, page4), chosen, direction="after")
    assert result.status == "blocked" and result.source is None and result.blocked_by_other


@pytest.mark.asyncio
async def test_blocked_inside_current_source_does_not_read_file():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, 10)
    other = candidate("script", page3, 15, 20)
    selection, submission = setup([chosen, other], ("auto",))
    reader = FakeReader()
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=reader)
    result = await fetch(fetcher, selection, submission, (page3,), chosen, direction="after")
    assert result.status == "blocked" and reader.calls == []


@pytest.mark.asyncio
async def test_failed_page_is_reported_and_skipped():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader(failed={4}))
    result = await fetch(fetcher, selection, submission, (page3,), chosen, direction="after")
    assert result.status == "read" and result.source.location["unit_no"] == 5
    assert result.unread_units == (UnreadUnit(4, "vlm_failed"),)


@pytest.mark.asyncio
async def test_last_page_reports_file_boundary():
    page5 = page_source(5)
    chosen = candidate("end", page5, 0, len(page5.text))
    selection, submission = setup([chosen], ("end",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await fetch(fetcher, selection, submission, (page5,), chosen, direction="after")
    assert result.status == "file_boundary" and result.reached_file_boundary
    first = page_source(1)
    chosen = candidate("start", first, 0, 3)
    selection, submission = setup([chosen], ("start",))
    result = await fetch(fetcher, selection, submission, (first,), chosen, direction="before")
    assert result.status == "file_boundary"


@pytest.mark.asyncio
async def test_access_and_extraction_changes_stop_reading():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    denied = SelectedFileContextFetcher(catalog=FakeCatalog("file_not_found"), reader=FakeReader())
    result = await fetch(denied, selection, submission, (page3,), chosen, direction="after")
    assert result.status == "access_denied" and result.error_code == "file_not_found"
    changed = SelectedFileContextFetcher(
        catalog=FakeCatalog(), reader=FakeReader(extraction=uuid4())
    )
    result = await fetch(changed, selection, submission, (page3,), chosen, direction="after")
    assert result.status == "extraction_changed" and result.source is None


@pytest.mark.asyncio
async def test_message_source_and_missing_position_are_not_fetched():
    message = SourceEvidence(
        source_id="message:1", kind="message", text="검수 자동화", location={"message_id": 1}
    )
    chosen = candidate("auto", message, 0, 2)
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await fetch(fetcher, selection, submission, (message,), chosen, direction="after")
    assert result.status == "not_file_source"
    broken = page_source(3).model_copy(update={"location": {"file_id": str(FILE_ID)}})
    chosen = candidate("auto", broken, 0, 2)
    selection, submission = setup([chosen], ("auto",))
    result = await fetch(fetcher, selection, submission, (broken,), chosen, direction="after")
    assert result.status == "position_unknown"


@pytest.mark.asyncio
async def test_repeated_fetches_cover_following_and_preceding_text_without_gaps():
    page3 = page_source(3, 4, 15)
    chosen = candidate("auto", page3, 0, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    after = []
    position = None
    while True:
        result = await fetch(
            fetcher,
            selection,
            submission,
            (page3,),
            chosen,
            direction="after",
            from_position=position,
            max_chars=7,
        )
        if result.status != "read":
            assert result.status == "file_boundary"
            break
        after.append(result.source.text)
        position = result.next_position
        if position is None:
            assert result.reached_file_boundary
            break
    assert "".join(after) == PAGES[2][15:] + "".join(PAGES[3:])
    before = []
    position = None
    while True:
        result = await fetch(
            fetcher,
            selection,
            submission,
            (page3,),
            chosen,
            direction="before",
            from_position=position,
            max_chars=9,
        )
        assert result.status == "read"
        before.insert(0, result.source.text)
        position = result.next_position
        if position is None:
            assert result.reached_file_boundary
            break
    assert "".join(before) == "".join(PAGES[:2]) + PAGES[2][:4]


@pytest.mark.asyncio
async def test_rejects_positions_toward_the_quote_and_foreign_selection():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    with pytest.raises(ValueError):
        await fetch(
            fetcher,
            selection,
            submission,
            (page3,),
            chosen,
            direction="after",
            from_position=(3, 5),
        )
    with pytest.raises(ValueError):
        await fetch(
            fetcher,
            selection,
            submission,
            (page3,),
            chosen,
            direction="before",
            from_position=(4, 0),
        )
    other = selection.model_copy(update={"activity_id": "21"})
    with pytest.raises(ValueError):
        await fetch(fetcher, other, submission, (page3,), chosen, direction="after")
