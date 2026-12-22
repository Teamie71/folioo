"""프로그램 설명: 첨부파일 원문 읽기·검색 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 나눠 읽기·이어 읽기·범위 읽기·실패 위치·검색(기호·유니코드 형태)·입력 한도·읽을 내용 없음·접근 실패·다른 사용자 차단 검증, 검색 발췌 최대 길이·재추출 중 읽기·이어 읽기 공백 검증, 잘린 일치의 검색어 제외·잘림 표시 검증 [FO-248] |
| 2026.12.21 | 최진혁 | 읽지 못한 파일의 실행별 실패 기록 검증 [FO-252] |
"""

import pytest

from features.experience_agent.integrations.files.catalog import FileAccessError
from features.experience_agent.integrations.files.flow import PreparedFile
from features.experience_agent.integrations.files.reader import MAX_EXCERPT_CHARS, FileReader
from features.experience_agent.storage.file_extraction import FileExtractionRepository
from tests.test_features.test_experience_agent.test_integrations.test_files.test_file_extraction_flow import (
    pdf_bytes,
)
from tests.test_features.test_experience_agent.test_integrations.test_files.test_file_extraction_flow import (
    setup as flow_setup,
)

# 3단계 흐름 테스트의 DB·가짜 다운로더 준비를 그대로 쓴다.
setup = flow_setup


def page_runner(texts):
    """쪽 번호별 원문을 돌려주고, None이면 그 쪽을 실패시킨다."""

    async def runner(path):
        text = texts[int(path.stem.split("-")[1]) - 1]
        if text is None:
            return {"status": "failed", "code": "visual_worker_failed"}
        return {"status": "completed", "text": text}

    return runner


def reader_for(make, texts, *, read_chars=8000):
    flow, catalog, downloader = make(
        "application/pdf", pdf_bytes(len(texts)), runner=page_runner(texts)
    )
    return FileReader(flow=flow, repository=flow._repository, read_chars=read_chars), downloader


@pytest.fixture
def call_args(setup, user_id):
    _, _, _, attachment_id = setup

    def args(reader):
        file = reader._flow._catalog.file
        return {
            "user_id": int(user_id),
            "activity_id": 200,
            "attachment_id": attachment_id,
            "request_id": file.request_id,
        }

    return args


@pytest.mark.asyncio
async def test_reading_in_chunks_covers_everything_once(setup, call_args):
    make, _, db, _ = setup
    texts = ["가" * 60, "나" * 60, ("다" * 40 + "\n") * 6, "끝"]
    reader, downloader = reader_for(make, texts, read_chars=100)
    args = call_args(reader)
    start, collected, calls = None, {}, 0
    while True:
        result = await reader.read_extracted_file(**args, start=start)
        calls += 1
        assert result.status == "completed"
        for passage in result.passages:
            assert len(passage.text) <= 100
            collected[passage.unit_no] = collected.get(passage.unit_no, "") + passage.text
        if result.next_position is None:
            assert result.notices == ()
            break
        assert "이어 읽으세요" in result.notices[0]
        start = result.next_position
    stored = await db.fetch(
        "SELECT unit_no,text FROM ai_file_extraction_unit u JOIN ai_file_extraction e "
        "ON e.id=u.extraction_id WHERE e.id=$1 ORDER BY unit_no",
        result.file.extraction_id,
    )
    assert collected == {r["unit_no"]: r["text"] for r in stored}
    # 3쪽(246자)은 줄 경계에서 나뉘어 여러 번에 걸쳐 읽힌다.
    assert calls >= 5
    assert downloader.calls == 1


@pytest.mark.asyncio
async def test_first_read_reports_location_and_range(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["첫 쪽", "둘째 쪽", "셋째 쪽"])
    result = await reader.read_extracted_file(**call_args(reader))
    assert [(p.location, p.text, p.unit_complete) for p in result.passages] == [
        ("원본 1쪽", "첫 쪽", True),
        ("원본 2쪽", "둘째 쪽", True),
        ("원본 3쪽", "셋째 쪽", True),
    ]
    assert result.read_range == "원본 1~3쪽 (전체 3쪽)"
    assert result.next_position is None
    assert (result.file.filename, result.file.total_units, result.file.location_type) == (
        "자료",
        3,
        "original_page",
    )


@pytest.mark.asyncio
async def test_range_reading(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["1쪽", "2쪽", "3쪽", "4쪽"])
    args = call_args(reader)
    middle = await reader.read_extracted_range(**args, start_unit=2, end_unit=3)
    assert [p.unit_no for p in middle.passages] == [2, 3]
    assert middle.next_position is None
    single = await reader.read_extracted_range(**args, start_unit=4)
    assert [p.text for p in single.passages] == ["4쪽"]
    out = await reader.read_extracted_range(**args, start_unit=9)
    assert (out.status, out.error_code) == ("failed", "position_out_of_range")
    assert out.notices == ("읽을 수 있는 위치는 1~4입니다.",)
    bad = await reader.read_extracted_range(**args, start_unit=3, end_unit=2)
    assert bad.error_code == "invalid_position"


@pytest.mark.asyncio
async def test_failed_pages_are_reported_with_successful_text(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["앞", None, "뒤"])
    result = await reader.read_extracted_file(**call_args(reader))
    assert result.status == "partial"
    assert [p.unit_no for p in result.passages] == [1, 3]
    assert [(f.unit_no, f.error_code) for f in result.failed_units] == [(2, "visual_worker_failed")]
    assert any("원본 2쪽" in n for n in result.notices)


@pytest.mark.asyncio
async def test_search_ignores_spacing_and_case_and_ranks_by_terms(setup, call_args):
    make, _, _, _ = setup
    texts = [
        "서론입니다. 결제오류가 한 번 났습니다.",
        "API Error 때문에 결제  오류를 고치고 환불 절차도 바꿨습니다.",
        "관계없는 쪽",
    ]
    reader, _ = reader_for(make, texts)
    result = await reader.search_document_segments(
        **call_args(reader), terms=["결제 오류", "환불", "api error", "없는말", "결제 오류"]
    )
    assert result.status == "completed"
    assert [(h.location, h.terms) for h in result.hits] == [
        ("원본 2쪽", ("api error", "결제 오류", "환불")),
        ("원본 1쪽", ("결제 오류",)),
    ]
    assert result.total_matches == 4
    assert result.unmatched_terms == ("없는말",)
    assert "결제오류" in result.hits[1].snippet


@pytest.mark.asyncio
async def test_search_snippet_keeps_only_context(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["가" * 400 + "목표" + "나" * 400])
    result = await reader.search_document_segments(**call_args(reader), terms=["목표"])
    snippet = result.hits[0].snippet
    assert snippet.startswith("…") and snippet.endswith("…")
    assert len(snippet) == 150 * 2 + 2 + 2


@pytest.mark.asyncio
async def test_search_without_hits_does_not_claim_absence(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["내용", None])
    result = await reader.search_document_segments(**call_args(reader), terms=["매출"])
    assert result.hits == ()
    assert "단정하지 말고" in result.notices[0]
    assert any("원본 2쪽" in n for n in result.notices)
    empty = await reader.search_document_segments(**call_args(reader), terms=["  ", ""])
    assert empty.error_code == "empty_query"


@pytest.mark.asyncio
async def test_unreadable_files_ask_for_reupload(setup, call_args):
    make, _, _, _ = setup
    # 모든 쪽이 실패한 PDF
    reader, _ = reader_for(make, ["", ""])
    result = await reader.read_extracted_file(**call_args(reader))
    assert (result.status, result.error_code) == ("failed", "all_units_failed")
    assert "다시 첨부" in result.notices[0]


@pytest.mark.asyncio
async def test_unreadable_files_are_collected_for_the_screen(setup, call_args):
    from features.experience_agent.integrations.files.failures import collect_file_failures

    make, _, _, _ = setup
    reader, _ = reader_for(make, ["", ""])
    args = call_args(reader)
    with collect_file_failures() as failed:
        await reader.read_extracted_file(**args)
    assert failed == {args["attachment_id"]}

    flow, _, _ = make("text/plain", b"   \n  \n")
    empty = FileReader(flow=flow, repository=flow._repository)
    args = call_args(empty)
    with collect_file_failures() as failed:
        await empty.read_extracted_file(**args)
    assert failed == {args["attachment_id"]}

    good, _ = reader_for(make, ["내용"])
    args = call_args(good)
    with collect_file_failures() as failed:
        await good.read_extracted_file(**args)
    assert failed == set()


@pytest.mark.asyncio
async def test_completed_file_without_text(setup, call_args):
    make, _, _, _ = setup
    flow, _, _ = make("text/plain", b"   \n  \n")
    reader = FileReader(flow=flow, repository=flow._repository)
    result = await reader.read_extracted_file(**call_args(reader))
    assert (result.status, result.error_code) == ("failed", "no_readable_content")
    assert "다시 첨부" in result.notices[0]


@pytest.mark.asyncio
async def test_access_failure_and_in_progress_are_returned_not_raised(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["내용"])
    args = call_args(reader)
    reader._flow._catalog.error = FileAccessError("file_deleted")
    result = await reader.read_extracted_file(**args)
    assert (result.status, result.error_code) == ("failed", "file_deleted")

    class Busy:
        async def ensure_file_extracted(self, **kwargs):
            return PreparedFile(reader._flow._catalog.file, "in_progress")

    busy = FileReader(flow=Busy(), repository=FileExtractionRepository(None))
    result = await busy.search_document_segments(**args, terms=["내용"])
    assert (result.status, result.retryable) == ("in_progress", True)


@pytest.mark.asyncio
async def test_other_user_cannot_read_stored_units(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["비밀 내용"])
    result = await reader.read_extracted_file(**call_args(reader))
    extraction_id = (await reader._flow.ensure_file_extracted(**call_args(reader))).extraction_id
    repository = reader._repository
    own = await repository.read_units(
        user_id=call_args(reader)["user_id"], extraction_id=extraction_id
    )
    other = await repository.read_units(user_id=-1, extraction_id=extraction_id)
    assert [u.text for u in own] == [p.text for p in result.passages] == ["비밀 내용"]
    assert other == []
    assert not await repository.has_text(user_id=-1, extraction_id=extraction_id)


@pytest.mark.asyncio
async def test_search_handles_symbols_and_unicode_forms(setup, call_args):
    make, _, _, _ = setup
    text = "a.b*c+(d)? [e] $f^ \\h 😀 ＡＰＩ Straße ﬁle 줄\n바꿈 C++ C# aaaa"
    reader, _ = reader_for(make, [text])
    args = call_args(reader)
    expected = {
        "a.b*c+(d)?": 1,  # 정규식 기호를 글자 그대로 찾는다.
        "[e]": 1,
        "\\h": 1,
        "😀": 1,
        "api": 1,  # 전각 ＡＰＩ
        "STRASSE": 1,  # ß
        "file": 1,  # 합자 ﬁ
        "줄바꿈": 1,  # 줄바꿈으로 나뉜 단어
        "c#": 1,
        "aa": 3,  # 겹치는 일치도 센다.
        "email": 0,
    }
    for term, count in expected.items():
        result = await reader.search_document_segments(**args, terms=[term])
        assert result.total_matches == count, term


@pytest.mark.asyncio
async def test_search_and_position_input_limits(setup, call_args):
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["경험 내용"])
    args = call_args(reader)
    codes = {
        "too_many_terms": [f"단어{i}" for i in range(11)],
        "term_too_long": ["가" * 101],
        None: ["가" * 100, "경험", " 경험 ", "경 험"],
    }
    for code, terms in codes.items():
        result = await reader.search_document_segments(**args, terms=terms)
        assert result.error_code == code
    deduped = await reader.search_document_segments(**args, terms=["경험", " 경험 ", "경 험"])
    assert deduped.matched_terms == ("경험",)
    for limit in (0, -5, 1000):
        result = await reader.search_document_segments(**args, terms=["경험"], limit=limit)
        assert 1 <= len(result.hits) <= 10
    end = await reader.read_extracted_range(**args, start_unit=1, start_offset=len("경험 내용"))
    assert (end.status, end.passages, end.next_position) == ("completed", (), None)
    for kwargs in ({"start_unit": -1}, {"start_unit": 1, "start_offset": -3}):
        result = await reader.read_extracted_range(**args, **kwargs)
        assert result.error_code == "invalid_position"
    beyond = await reader.read_extracted_range(**args, start_unit=1, start_offset=999)
    assert beyond.error_code == "position_out_of_range"


@pytest.mark.asyncio
async def test_search_splits_merged_excerpts_at_max_length(setup, call_args):
    """반복 일치가 150자 이내로 이어져도 발췌 원문이 최대 길이를 넘기기 전에 분리한다."""
    make, _, _, _ = setup
    unit_text = ("프로젝트 " + "가" * 60 + " ") * 40
    reader, _ = reader_for(make, [unit_text])
    result = await reader.search_document_segments(**call_args(reader), terms=["프로젝트"])
    assert result.total_matches == 40
    assert len(result.hits) > 1
    for hit in result.hits:
        assert len(hit.text) <= MAX_EXCERPT_CHARS
        assert hit.text == unit_text[hit.start_offset : hit.end_offset]


@pytest.mark.asyncio
async def test_cancelled_retry_still_reads_previously_completed_page(setup, call_args):
    """1차 부분 성공 후 2차 재시도가 취소돼도 기존 성공 페이지를 계속 읽을 수 있다."""
    import asyncio

    make, _, _, _ = setup
    attempt = 0

    async def runner(path):
        nonlocal attempt
        if path.name == "page-1.pdf":
            return {"status": "completed", "text": "첫 쪽 원문"}
        attempt += 1
        if attempt == 1:
            return {"status": "failed", "code": "visual_worker_failed"}
        raise asyncio.CancelledError()

    flow, _, _ = make("application/pdf", pdf_bytes(2), runner=runner)
    reader = FileReader(flow=flow, repository=flow._repository)
    args = call_args(reader)

    first = await reader.read_extracted_file(**args)
    assert first.status == "partial" and [p.text for p in first.passages] == ["첫 쪽 원문"]

    with pytest.raises(asyncio.CancelledError):
        await reader.read_extracted_file(**args)

    after = await reader.read_extracted_file(**args)
    assert after.status == "partial"
    assert [p.text for p in after.passages] == ["첫 쪽 원문"]
    assert [(f.unit_no, f.error_code) for f in after.failed_units] == [(2, "visual_worker_failed")]


@pytest.mark.asyncio
async def test_concurrent_reextraction_between_prepare_and_read_returns_in_progress(
    setup, call_args
):
    """partial 확인 직후 다른 요청이 재추출을 시작하면 빈 결과 대신 in_progress를 반환한다."""
    make, _, _, _ = setup
    reader, _ = reader_for(make, ["첫 쪽 원문", None])
    args = call_args(reader)

    first = await reader.read_extracted_file(**args)
    assert first.status == "partial"
    extraction_id = first.file.extraction_id

    original_prepare = reader._prepare
    record = await reader._repository.find(
        user_id=args["user_id"],
        attachment_id=args["attachment_id"],
        source_version=reader._flow._catalog.file.source_version,
        pipeline_versions=[
            await reader._repository._pool.fetchval(
                "SELECT pipeline_version FROM ai_file_extraction WHERE id=$1", extraction_id
            )
        ],
    )
    assert record is not None

    async def prepare_then_start_retry(*p_args, **p_kwargs):
        prepared = await original_prepare(*p_args, **p_kwargs)
        await reader._repository.claim(
            user_id=args["user_id"],
            attachment_id=args["attachment_id"],
            source_version=reader._flow._catalog.file.source_version,
            pipeline_version=record.pipeline_version,
            extractor=record.extractor,
            max_attempts=5,
        )
        return prepared

    reader._prepare = prepare_then_start_retry
    read_res = await reader.read_extracted_file(**args)
    assert (read_res.status, read_res.retryable) == ("in_progress", True)

    # 이미 running 상태에서도 snapshot 조회는 동일하게 in_progress를 반환한다.
    async def stale_partial_prepare(*p_args, **p_kwargs):
        return PreparedFile(
            reader._flow._catalog.file,
            "partial",
            extraction_id=extraction_id,
            extractor=record.extractor,
            unit_count=2,
        )

    reader._prepare = stale_partial_prepare
    search_res = await reader.search_document_segments(**args, terms=["첫"])
    assert (search_res.status, search_res.retryable) == ("in_progress", True)


@pytest.mark.asyncio
async def test_continuation_read_preserves_trailing_whitespace(setup, call_args):
    """이어 읽기에서 남은 원문이 공백뿐이어도 건너뛰지 않고 오프셋과 원문을 반환한다."""
    make, _, _, _ = setup
    text = "가나다라마바사아자차" + " " * 15
    reader, _ = reader_for(make, [text], read_chars=12)
    args = call_args(reader)
    first = await reader.read_extracted_file(**args)
    assert first.next_position is not None
    second = await reader.read_extracted_file(**args, start=first.next_position)
    assert second.status == "completed"
    combined = "".join(p.text for p in first.passages) + "".join(p.text for p in second.passages)
    while second.next_position is not None:
        second = await reader.read_extracted_file(**args, start=second.next_position)
        combined += "".join(p.text for p in second.passages)
    assert combined == text


@pytest.mark.asyncio
async def test_whitespace_only_segment_is_preserved_in_non_empty_file(setup, call_args):
    """읽을 내용이 있는 TXT 파일에서는 공백만으로 이뤄진 독립 구간도 offset=0에서 건너뛰지 않는다."""
    make, _, _, _ = setup
    raw = "A\n" + " " * 3001 + "\nB"
    flow, _, _ = make("text/plain", raw.encode("utf-8"))
    reader = FileReader(flow=flow, repository=flow._repository, read_chars=10_000)
    args = call_args(reader)
    full = await reader.read_extracted_file(**args)
    assert full.status == "completed"
    assert "".join(p.text for p in full.passages) == raw
    # 공백만으로 이뤄진 구간을 단독 범위로 읽어도 그대로 반환한다.
    blank_unit = next(p.unit_no for p in full.passages if not p.text.strip())
    single = await reader.read_extracted_range(**args, start_unit=blank_unit, end_unit=blank_unit)
    assert single.status == "completed" and len(single.passages) == 1
    assert single.passages[0].text and not single.passages[0].text.strip()


@pytest.mark.asyncio
async def test_search_terms_list_only_matches_fully_inside_excerpt(setup, call_args):
    """일치가 발췌 길이보다 길어 잘리면 그 검색어를 terms에 넣지 않고 잘림을 표시한다."""
    make, _, _, _ = setup
    unit_text = "A" + " " * 1000 + "B 끝"
    reader, _ = reader_for(make, [unit_text])
    result = await reader.search_document_segments(**call_args(reader), terms=["AB"])
    [hit] = result.hits
    assert hit.terms == () and hit.match_cut is True
    assert result.matched_terms == ("AB",)

    whole = await reader.search_document_segments(**call_args(reader), terms=["끝"])
    assert whole.hits[0].terms == ("끝",) and whole.hits[0].match_cut is False
