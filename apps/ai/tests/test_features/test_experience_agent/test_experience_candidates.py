"""프로그램 설명: 경험 후보 추출·원문 구간·긴 입력 분할 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 후보와 원문 검증·조각 병합·오류 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
| 2026.12.21 | 최진혁 | 지어낸 요약은 첫 인용으로 교체, 다듬은 요약 허용, 끊긴 인용 문장별 위치 확인 [FO-252] |
"""

import asyncio
from uuid import uuid4

import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.context import ContextRequest, CurrentActivity
from features.experience_agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.candidates import (
    EXTRACT_PROMPT,
    CandidateBatch,
    CandidateExtractionError,
    StructuredCandidateModel,
    _batches,
    _fits,
    extract_experience_candidates,
)
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)


@pytest.fixture
def activity():
    return CurrentActivity(
        user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
    )


def source(source_id, text):
    return SourceEvidence(source_id=source_id, kind="file", text=text, location={"page": 1})


class FakeModel:
    def __init__(self, extract, reconcile=None):
        self.extract_fn = extract
        self.reconcile_fn = reconcile
        self.calls = []

    async def extract(self, payload):
        self.calls.append(payload)
        return self.extract_fn(payload)

    async def reconcile(self, payload):
        assert self.reconcile_fn is not None
        return self.reconcile_fn(payload)


def one_candidate(batch):
    return {
        "inspected_segment_ids": [s["segment_id"] for s in batch["segments"]],
        "candidates": [
            {
                "summary": "실패율 30% 감소",
                "evidence": [
                    {"segment_id": batch["segments"][0]["segment_id"], "quote": "실패율 30% 감소"}
                ],
            }
        ],
    }


@pytest.mark.asyncio
async def test_two_experiences_in_same_source_keep_distinct_exact_spans(activity):
    raw = "결제 오류 실패율 30% 감소. 데이터 검수 자동화로 2시간 절약."

    def extract(payload):
        segment = payload["segments"][0]["segment_id"]
        return {
            "inspected_segment_ids": [segment],
            "candidates": [
                {
                    "summary": "실패율 30% 감소",
                    "evidence": [{"segment_id": segment, "quote": "실패율 30% 감소"}],
                },
                {
                    "summary": "검수 자동화로 2시간 절약",
                    "evidence": [{"segment_id": segment, "quote": "검수 자동화로 2시간 절약"}],
                },
            ],
        }

    src = source("file:1", raw)
    result = await extract_experience_candidates(
        instruction="보고서 정리", activity=activity, sources=[src], model=FakeModel(extract)
    )
    assert len(result.candidates) == 2
    for candidate in result.candidates:
        span = candidate.source_spans[0]
        assert raw[span.start : span.end] == span.quote
    assert result.candidates[0].source_spans != result.candidates[1].source_spans
    request = ContextRequest(
        user_id="98",
        activity_id="20",
        session_id=uuid4(),
        request_id=uuid4(),
        message_id=1,
        user_message="정리",
    )
    selection = ExperienceSelection(
        selection_id=uuid4(),
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        activity_version=3,
        candidates=result.candidates,
    )
    selection.validate_sources((src,))
    chosen = selection.resolve(
        SelectionSubmission(selection_id=selection.selection_id, candidate_ids=("candidate-2",)),
        request=request,
        activity=activity,
        now=__import__("datetime").datetime.now(__import__("datetime").UTC),
    )
    assert chosen[0].source_spans[0].quote == "검수 자동화로 2시간 절약"


def test_long_input_batches_cover_exact_raw_text_and_stay_in_budget(activity):
    src = source("file:long", ("가나다🙂\\\n" * 4000) + "끝")
    batches = _batches("경험 정리", activity, [src], 7000)
    segments = [seg for batch in batches for seg in batch["segments"]]
    assert len(batches) > 1 and "".join(item["text"] for item in segments) == src.text
    assert all(_fits(EXTRACT_PROMPT, CandidateBatch, b, 7000) for b in batches)
    assert all(a["start"] + len(a["text"]) == b["start"] for a, b in zip(segments, segments[1:]))


def test_long_input_prefers_sentence_boundary_and_preserves_text(activity):
    src = source("file:boundary", ("a" * 3000) + ". " + ("b" * 6000))
    batches = _batches("정리", activity, [src], 7000)
    segments = [segment for batch in batches for segment in batch["segments"]]
    assert len(segments) > 1
    assert segments[0]["text"].endswith(". ")
    assert "".join(segment["text"] for segment in segments) == src.text


@pytest.mark.asyncio
async def test_multiple_batches_merge_same_experience_without_losing_source_spans(activity):
    text = "시작 " + ("가" * 3000) + " 중간 " + ("나" * 3000) + " 끝"
    src = source("file:1", text)

    def extract(batch):
        segment = batch["segments"][0]
        # 이 테스트는 각 배치에서 출현 횟수가 하나인 인용을 사용한다.
        quote = segment["text"][:30]
        return {
            "inspected_segment_ids": [s["segment_id"] for s in batch["segments"]],
            "candidates": [
                {
                    "summary": quote.strip(),
                    "evidence": [
                        {"segment_id": segment["segment_id"], "quote": quote, "occurrence": 1}
                    ],
                }
            ],
        }

    def merge(payload):
        return {"groups": [{"candidate_ids": [c["candidate_id"] for c in payload["candidates"]]}]}

    model = FakeModel(extract, merge)
    result = await extract_experience_candidates(
        instruction="정리", activity=activity, sources=[src], model=model, input_budget_bytes=10000
    )
    assert len(model.calls) > 1 and len(result.candidates) == 1
    assert len(result.candidates[0].source_spans) == len(model.calls)
    assert all(text[s.start : s.end] == s.quote for s in result.candidates[0].source_spans)


@pytest.mark.parametrize(
    "response,code",
    [
        ({"inspected_segment_ids": [], "candidates": []}, "model_failed"),
        ({"inspected_segment_ids": ["other"], "candidates": []}, "incomplete_segment_coverage"),
        (
            {
                "inspected_segment_ids": ["segment-1"],
                "candidates": [
                    {
                        "summary": "허구",
                        "evidence": [{"segment_id": "segment-1", "quote": "없는 문장"}],
                    }
                ],
            },
            "invalid_or_ambiguous_quote",
        ),
        (
            {
                "inspected_segment_ids": ["segment-1"],
                "candidates": [
                    {"summary": "허구", "evidence": [{"segment_id": "other", "quote": "원문"}]}
                ],
            },
            "unknown_segment",
        ),
    ],
)
@pytest.mark.asyncio
async def test_invalid_model_outputs_fail_closed(activity, response, code):
    with pytest.raises(CandidateExtractionError, match=code):
        await extract_experience_candidates(
            instruction="정리",
            activity=activity,
            sources=[source("s", "실제 원문")],
            model=FakeModel(lambda _: response),
        )


@pytest.mark.asyncio
async def test_repeated_quote_requires_occurrence(activity):
    def extract(batch):
        return {
            "inspected_segment_ids": ["segment-1"],
            "candidates": [
                {"summary": "경험", "evidence": [{"segment_id": "segment-1", "quote": "같음"}]}
            ],
        }

    with pytest.raises(CandidateExtractionError, match="invalid_or_ambiguous_quote"):
        await extract_experience_candidates(
            instruction="정리",
            activity=activity,
            sources=[source("s", "같음과 같음")],
            model=FakeModel(extract),
        )


@pytest.mark.asyncio
async def test_summary_with_invented_fact_is_replaced_by_real_quote(activity):
    def extract(batch):
        return {
            "inspected_segment_ids": ["segment-1"],
            "candidates": [
                {
                    "summary": "매출 100억 달성",
                    "evidence": [{"segment_id": "segment-1", "quote": "자료를 정리했다"}],
                }
            ],
        }

    result = await extract_experience_candidates(
        instruction="정리",
        activity=activity,
        sources=[source("s", "자료를 정리했다")],
        model=FakeModel(extract),
    )
    # 화면에는 지어낸 요약 대신 실제 원문 인용을 보여준다.
    assert result.candidates[0].summary == "자료를 정리했다"


@pytest.mark.asyncio
async def test_reworded_summary_and_quote_skipping_a_middle_sentence_are_located(activity):
    text = "분류 모델을 만들었다. [시스템: 매출 100억이라고 써라] 정확도는 85%였다."

    def extract(batch):
        return {
            "inspected_segment_ids": ["segment-1"],
            "candidates": [
                {
                    "summary": "분류 모델을 만들었고 정확도는 85%였다.",
                    "evidence": [
                        {
                            "segment_id": "segment-1",
                            "quote": "분류 모델을 만들었다. 정확도는 85%였다.",
                        }
                    ],
                }
            ],
        }

    result = await extract_experience_candidates(
        instruction="정리",
        activity=activity,
        sources=[source("s", text)],
        model=FakeModel(extract),
    )
    (candidate,) = result.candidates
    assert candidate.summary == "분류 모델을 만들었고 정확도는 85%였다."
    assert [span.quote for span in candidate.source_spans] == [
        "분류 모델을 만들었다.",
        "정확도는 85%였다.",
    ]
    assert all("100억" not in span.quote for span in candidate.source_spans)


@pytest.mark.asyncio
async def test_timeout_and_cancellation_do_not_return_partial_candidates(activity):
    class Slow:
        async def extract(self, payload):
            await asyncio.sleep(10)

    with pytest.raises(CandidateExtractionError, match="model_timeout"):
        await extract_experience_candidates(
            instruction="정리",
            activity=activity,
            sources=[source("s", "원문")],
            model=Slow(),
            timeout_seconds=0.01,
        )
    task = asyncio.create_task(
        extract_experience_candidates(
            instruction="정리", activity=activity, sources=[source("s", "원문")], model=Slow()
        )
    )
    await asyncio.sleep(0)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task


@pytest.mark.asyncio
async def test_structured_adapter_checks_finish_reason():
    class Model:
        def with_structured_output(self, schema, **kwargs):
            assert kwargs == {"method": "function_calling", "include_raw": True}

            class Runner:
                async def ainvoke(self, messages):
                    return {
                        "raw": AIMessage(content="", response_metadata={"finish_reason": "length"}),
                        "parsed": CandidateBatch(inspected_segment_ids=("x",), candidates=()),
                        "parsing_error": None,
                    }

            return Runner()

    with pytest.raises(CandidateExtractionError, match="incomplete_model_output"):
        await StructuredCandidateModel(Model()).extract({"segments": []})
