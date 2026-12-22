"""프로그램 설명: 선택 경험별 원문 묶음과 원문 부족 시 추가 조회·재계획 검증

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 경험별 인용·주변 원문 분리, 이웃 쪽 선조회·이어 읽기 기록·읽는 양 상한, 공유 구간 표시, needs_source 재계획·재조회 방지·상태별 안내 검증 [FO-252] |
"""

import pytest

from features.experience_agent.agent.context import CurrentActivity
from features.experience_agent.agent.state import DraftState, SourceEvidence
from features.experience_agent.integrations.files.reader import FileInfo
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.experience_organize.planning.planning import (
    build_selected_organize_handler,
)
from features.experience_agent.tools.experience_organize.sources.bundle import (
    build_selected_sources,
)
from features.experience_agent.tools.experience_organize.sources.file_context import (
    SelectedFileContextFetcher,
)
from features.experience_agent.tools.file_lookup.tool import _source
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selected_file_context import (
    EXTRACTION,
    FILE_ID,
    PAGES,
    REQUEST,
    FakeCatalog,
    FakeReader,
    candidate,
    page_source,
    setup,
)

ACTIVITY = CurrentActivity(
    user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
)


def by_candidate(sources):
    groups = {}
    for source in sources:
        groups.setdefault(source.location["candidate_id"], []).append(source)
    return groups


@pytest.mark.asyncio
async def test_each_selected_experience_gets_its_own_quotes_and_context():
    message = SourceEvidence(
        source_id="message:1",
        kind="message",
        text="결제 오류를 해결했다. 검수 자동화로 2시간을 줄였다.",
        location={"message_id": 1},
    )
    first, second = candidate("pay", message, 0, 5), candidate("auto", message, 13, 19)
    selection, submission = setup([first, second], ("pay", "auto"))
    result = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(message,)
    )
    groups = by_candidate(result.sources)
    assert set(groups) == {"pay", "auto"}
    pay_text = " ".join(s.text for s in groups["pay"])
    auto_text = " ".join(s.text for s in groups["auto"])
    assert "검수" not in pay_text and "결제" not in auto_text
    roles = {(s.location["candidate_id"], s.location["role"]) for s in result.sources}
    assert roles == {("pay", "quote"), ("pay", "context"), ("auto", "quote"), ("auto", "context")}
    assert all(s.location["selection_id"] == str(selection.selection_id) for s in result.sources)
    assert len({s.source_id for s in result.sources}) == len(result.sources)
    assert result.notes == ()


@pytest.mark.asyncio
async def test_file_experience_at_page_end_reads_next_page_and_keeps_where_to_continue():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    result = await build_selected_sources(
        request=REQUEST,
        selection=selection,
        submission=submission,
        sources=(page3,),
        fetcher=fetcher,
        fetch_chars=10,
    )
    contexts = [s for s in result.sources if s.location["role"] == "context"]
    fetched = [s for s in contexts if s.location.get("direction") == "after"]
    assert fetched[0].text == PAGES[3][:10] and fetched[0].location["unit_no"] == 4
    assert fetched[0].location["extend"][0]["position"] == [4, 10]
    before = [s for s in contexts if s.location.get("direction") == "before"]
    assert before[0].location["unit_no"] == 2
    # 처음 창은 이미 이웃 쪽을 읽었으므로 같은 위치를 다시 읽을 기록을 남기지 않는다.
    assert contexts[0].location["extend"] == []


@pytest.mark.asyncio
async def test_without_fetcher_window_keeps_extend_record_and_unread_page_is_noted():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    plain = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(page3,)
    )
    window = next(s for s in plain.sources if s.location["role"] == "context")
    assert {item["direction"] for item in window.location["extend"]} == {"before", "after"}
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader(failed={4}))
    noted = await build_selected_sources(
        request=REQUEST,
        selection=selection,
        submission=submission,
        sources=(page3,),
        fetcher=fetcher,
    )
    assert {"reason": "unit_unreadable", "unit_no": 4}.items() <= noted.notes[0].items()


def tool_context(sources):
    return ToolExecutionContext(
        request=REQUEST,
        activity=ACTIVITY,
        tool_call_id="call",
        sources=sources,
        draft=DraftState(),
    )


def planned(value, candidate_id, ref):
    source = next(s for s in value.sources if s.source_id == ref)
    return {
        "status": "planned",
        "selected_candidate_ids": [candidate_id],
        "items": [
            {
                "change": {
                    "item_id": "n1",
                    "action": "update",
                    "target_id": "30",
                    "content": source.text,
                },
                "candidate_ids": [candidate_id],
                "source_refs": [ref],
            }
        ],
        "coverage": [
            {
                "candidate_id": candidate_id,
                "source_ref": s.source_id,
                "location": s.location,
                "status": "confirmed",
            }
            for s in value.sources
        ],
    }


async def allow(plan, ctx):
    return True


@pytest.mark.asyncio
async def test_needs_source_reads_more_of_the_file_and_plans_again():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    prepared = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(page3,)
    )
    calls = []

    async def planner(value):
        calls.append(value)
        if len(calls) == 1:
            assert value.bundles[0].extendable == ("before", "after")
            return {
                "status": "needs_source",
                "selected_candidate_ids": ["auto"],
                "followup": {
                    "reason": "결과 수치가 다음 쪽에 있을 수 있습니다.",
                    "ranges": [{"candidate_id": "auto", "direction": "after"}],
                },
            }
        added = next(s for s in value.sources if s.location.get("unit_no") == 4)
        return planned(value, "auto", added.source_id)

    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader())
    handler = build_selected_organize_handler(planner, allow, fetcher)
    registry = ToolRegistry({"experience_organize": handler})
    refs = [s.source_id for s in prepared.sources]
    result = await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": refs},
        tool_context((page3, *prepared.sources)),
    )
    assert len(calls) == 2
    assert result.data["plan"]["status"] == "planned"
    assert result.draft.items[0]["content"] == PAGES[3]
    assert [s.location["unit_no"] for s in result.sources] == [4]
    assert result.sources[0].location["extended_from"] == ["after", [3, len(PAGES[2])]]


@pytest.mark.asyncio
async def test_unresolved_needs_source_and_clarification_do_not_create_draft():
    message = SourceEvidence(
        source_id="message:1", kind="message", text="검수 자동화", location={"message_id": 1}
    )
    chosen = candidate("auto", message, 0, 5)
    selection, submission = setup([chosen], ("auto",))
    prepared = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(message,)
    )
    refs = [s.source_id for s in prepared.sources]

    async def missing(value):
        return {
            "status": "needs_source",
            "selected_candidate_ids": ["auto"],
            "followup": {"reason": "결과가 없습니다.", "source_refs": [refs[0]]},
        }

    registry = ToolRegistry(
        {
            "experience_organize": build_selected_organize_handler(
                missing,
                allow,
                SelectedFileContextFetcher(catalog=FakeCatalog(), reader=FakeReader()),
            )
        }
    )
    result = await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": refs},
        tool_context(prepared.sources),
    )
    assert result.draft is None and "추측" in result.data["notices"][0]

    async def ask(value):
        return {
            "status": "needs_clarification",
            "selected_candidate_ids": ["auto"],
            "followup": {"reason": "기간 불명", "question": "언제 진행한 일인가요?"},
        }

    registry = ToolRegistry({"experience_organize": build_selected_organize_handler(ask, allow)})
    result = await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": refs},
        tool_context(prepared.sources),
    )
    assert result.draft is None
    assert result.data["plan"]["followup"]["question"] == "언제 진행한 일인가요?"


@pytest.mark.asyncio
async def test_plan_cannot_use_another_experiences_source_or_mix_selections():
    message = SourceEvidence(
        source_id="message:1",
        kind="message",
        text="결제 오류를 해결했다. 검수 자동화로 2시간을 줄였다.",
        location={"message_id": 1},
    )
    first, second = candidate("pay", message, 0, 5), candidate("auto", message, 13, 19)
    selection, submission = setup([first, second], ("pay", "auto"))
    prepared = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(message,)
    )
    groups = by_candidate(prepared.sources)
    pay_quote = groups["pay"][0].source_id

    async def cross(value):
        plan = planned(value, "auto", pay_quote)
        plan["selected_candidate_ids"] = ["pay", "auto"]
        plan["coverage"] = [
            {
                "candidate_id": s.location["candidate_id"],
                "source_ref": s.source_id,
                "location": s.location,
                "status": "confirmed",
            }
            for s in value.sources
        ]
        return plan

    registry = ToolRegistry({"experience_organize": build_selected_organize_handler(cross, allow)})
    refs = [s.source_id for s in prepared.sources]
    with pytest.raises(ToolDispatchError, match="맞지 않는"):
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": refs},
            tool_context(prepared.sources),
        )
    other_selection, other_submission = setup([first], ("pay",))
    other = await build_selected_sources(
        request=REQUEST,
        selection=other_selection,
        submission=other_submission,
        sources=(message,),
    )
    with pytest.raises(ToolDispatchError, match="같은 선택"):
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": [refs[0], other.sources[0].source_id]},
            tool_context((*prepared.sources, *other.sources)),
        )


@pytest.mark.asyncio
async def test_referencing_one_source_includes_the_whole_experience_only():
    message = SourceEvidence(
        source_id="message:1",
        kind="message",
        text="결제 오류를 해결했다. 검수 자동화로 2시간을 줄였다.",
        location={"message_id": 1},
    )
    first, second = candidate("pay", message, 0, 5), candidate("auto", message, 13, 19)
    selection, submission = setup([first, second], ("pay", "auto"))
    prepared = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(message,)
    )
    seen = []

    async def planner(value):
        seen.append(value)
        quote = value.bundles[0].quotes[0].source_id
        return planned(value, "auto", quote)

    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(planner, allow)}
    )
    auto_quote = by_candidate(prepared.sources)["auto"][0].source_id
    await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": [auto_quote]},
        tool_context((message, *prepared.sources)),
    )
    assert [b.candidate_id for b in seen[0].bundles] == ["auto"]
    assert {s.location["candidate_id"] for s in seen[0].sources} == {"auto"}
    assert len(seen[0].bundles[0].context) == 1


@pytest.mark.asyncio
async def test_repeated_needs_source_reads_onward_without_rereading_and_stops_at_limit():
    page3 = page_source(3)
    chosen = candidate("auto", page3, 4, len(page3.text))
    selection, submission = setup([chosen], ("auto",))
    prepared = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(page3,)
    )

    async def always_missing(value):
        return {
            "status": "needs_source",
            "selected_candidate_ids": ["auto"],
            "followup": {
                "reason": "더 필요합니다.",
                "ranges": [{"candidate_id": "auto", "direction": "after"}],
            },
        }

    reader = FakeReader()
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=reader)
    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(always_missing, allow, fetcher)}
    )
    refs = [s.source_id for s in prepared.sources]
    result = await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": refs},
        tool_context((page3, *prepared.sources)),
    )
    texts = [s.text for s in result.sources]
    assert len(texts) == 2 and "".join(texts) == (PAGES[3] + PAGES[4])[: len("".join(texts))]
    assert len({s.source_id for s in result.sources}) == 2
    assert result.draft is None and result.data["plan"]["status"] == "needs_source"


@pytest.mark.asyncio
async def test_direction_with_nothing_more_is_not_read_again_in_later_rounds():
    page5 = page_source(5)
    chosen = candidate("end", page5, 0, len(page5.text))
    selection, submission = setup([chosen], ("end",))
    prepared = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(page5,)
    )

    async def missing(value):
        return {
            "status": "needs_source",
            "selected_candidate_ids": ["end"],
            "followup": {
                "reason": "더 필요합니다.",
                "ranges": [
                    {"candidate_id": "end", "direction": "after"},
                    {"candidate_id": "end", "direction": "before"},
                ],
            },
        }

    reader = FakeReader()
    fetcher = SelectedFileContextFetcher(catalog=FakeCatalog(), reader=reader)
    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(missing, allow, fetcher)}
    )
    result = await registry.execute(
        "experience_organize",
        {"instruction": "정리", "source_refs": [s.source_id for s in prepared.sources]},
        tool_context(prepared.sources),
    )
    after_reads = [call for call in reader.calls if call[0] == 5]
    assert len(after_reads) == 1
    assert {"direction": "after", "reason": "file_boundary"}.items() <= result.data["notes"][
        0
    ].items()


@pytest.mark.asyncio
async def test_first_fetch_total_is_capped_and_rest_is_kept_for_later():
    pages = ["가" * 3000 for _ in range(10)]
    reader = FakeReader(pages=pages)
    info = FileInfo(FILE_ID, "회고.pdf", len(pages), "page", EXTRACTION)
    sources = tuple(_source(info, n, "page", 0, 3000, pages[n - 1]) for n in (2, 4, 6, 8))
    chosen = [candidate(f"c{n}", s, 0, 3000) for n, s in enumerate(sources)]
    selection, submission = setup(chosen, tuple(c.candidate_id for c in chosen))
    result = await build_selected_sources(
        request=REQUEST,
        selection=selection,
        submission=submission,
        sources=sources,
        fetcher=SelectedFileContextFetcher(catalog=FakeCatalog(), reader=reader),
        fetch_total_chars=5000,
    )
    fetched = [s for s in result.sources if s.location.get("file_source_id")]
    assert sum(len(s.text) for s in fetched) == 5000
    kept = [
        r for s in result.sources if s.location["role"] == "context" for r in s.location["extend"]
    ]
    assert len(kept) >= 6


@pytest.mark.asyncio
async def test_text_between_two_selected_experiences_is_marked_shared():
    message = SourceEvidence(
        source_id="message:1",
        kind="message",
        text="결제 오류를 해결했다. 팀장 칭찬. 검수 자동화로 줄였다.",
        location={"message_id": 1},
    )
    selection, submission = setup(
        [candidate("pay", message, 0, 5), candidate("auto", message, 18, 23)], ("pay", "auto")
    )
    result = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(message,)
    )
    shared = {
        s.location["candidate_id"]: s.location.get("shared_with")
        for s in result.sources
        if s.location["role"] == "context"
    }
    assert shared == {"pay": ["auto"], "auto": ["pay"]}
    alone = SourceEvidence(
        source_id="message:2",
        kind="message",
        text="결제 오류를 해결했다.",
        location={"message_id": 2},
    )
    selection, submission = setup([candidate("pay", alone, 0, 5)], ("pay",))
    result = await build_selected_sources(
        request=REQUEST, selection=selection, submission=submission, sources=(alone,)
    )
    assert all("shared_with" not in s.location for s in result.sources)
