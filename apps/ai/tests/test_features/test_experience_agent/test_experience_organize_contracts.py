"""프로그램 설명: 경험 후보·복수 선택·변경 계획 계약 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 후보·출처·선택 범위와 변경 계획 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
"""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceCandidate,
    ExperiencePlan,
    ExperienceSelection,
    SelectionSubmission,
)


@pytest.fixture
def selection():
    request = ContextRequest(
        user_id="98",
        session_id=uuid4(),
        activity_id="20",
        request_id=uuid4(),
        message_id=1,
        user_message="두 경험 정리",
    )
    activity = CurrentActivity(
        user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
    )
    candidates = (
        ExperienceCandidate(candidate_id="one", summary="결제", source_refs=("src1",)),
        ExperienceCandidate(candidate_id="two", summary="검수", source_refs=("src2",)),
    )
    now = datetime.now(UTC)
    selection = ExperienceSelection(
        selection_id=uuid4(),
        user_id=request.user_id,
        session_id=request.session_id,
        activity_id=request.activity_id,
        request_id=request.request_id,
        activity_version=3,
        expires_at=now + timedelta(minutes=1),
        candidates=candidates,
    )
    sources = tuple(
        SourceEvidence(
            source_id=f"src{i}", kind="message", text=f"원문{i}", location={"message_id": i}
        )
        for i in (1, 2)
    )
    return selection, request, activity, sources, now


def test_multiple_selection_preserves_candidate_order_and_checks_sources(selection):
    value, request, activity, sources, now = selection
    value.validate_sources(sources)
    submitted = SelectionSubmission(selection_id=value.selection_id, candidate_ids=("two", "one"))
    assert [
        c.candidate_id
        for c in value.resolve(submitted, request=request, activity=activity, now=now)
    ] == ["one", "two"]
    with pytest.raises(ValueError, match="확보하지 않은"):
        value.validate_sources(sources[:1])
    assert ExperienceSelection.model_validate_json(value.model_dump_json()) == value


@pytest.mark.parametrize(
    "change", ["selection", "unknown", "request", "user", "activity", "version", "expired"]
)
def test_rejects_wrong_selection_scope_and_expiry(selection, change):
    value, request, activity, sources, now = selection
    submitted = SelectionSubmission(selection_id=value.selection_id, candidate_ids=("one",))
    if change == "selection":
        submitted = submitted.model_copy(update={"selection_id": uuid4()})
    if change == "unknown":
        submitted = submitted.model_copy(update={"candidate_ids": ("other",)})
    if change == "request":
        request = request.model_copy(update={"request_id": uuid4()})
    if change == "user":
        request = request.model_copy(update={"user_id": "99"})
    if change == "activity":
        activity = activity.model_copy(update={"activity_id": "21"})
    if change == "version":
        activity = activity.model_copy(update={"activity_version": 4})
    if change == "expired":
        now = value.expires_at
    with pytest.raises(ValueError):
        value.resolve(submitted, request=request, activity=activity, now=now)


@pytest.mark.parametrize("ids", [(), ("one", "one"), ("",)])
def test_empty_duplicate_or_blank_selection_is_rejected(ids):
    with pytest.raises(ValidationError):
        SelectionSubmission(selection_id=uuid4(), candidate_ids=ids)


def test_selected_candidates_can_contribute_to_one_change(selection):
    value, _, _, sources, _ = selection
    plan = ExperiencePlan.model_validate(
        {
            "status": "planned",
            "selected_candidate_ids": ["one", "two"],
            "items": [
                {
                    "change": {
                        "action": "update",
                        "item_id": "it1",
                        "target_id": "30",
                        "content": "두 경험 정리",
                    },
                    "candidate_ids": ["one", "two"],
                    "source_refs": ["src1", "src2"],
                }
            ],
            "coverage": [
                {
                    "candidate_id": "one",
                    "source_ref": "src1",
                    "location": {"message_id": 1},
                    "status": "confirmed",
                },
                {
                    "candidate_id": "two",
                    "source_ref": "src2",
                    "location": {"message_id": 2},
                    "status": "confirmed",
                },
                {
                    "candidate_id": "two",
                    "location": {"page": 2},
                    "status": "failed",
                    "reason": "페이지 추출 실패",
                },
            ],
        }
    )
    plan.validate_evidence(value.candidates, sources)
    assert ExperiencePlan.model_validate_json(plan.model_dump_json()) == plan


def test_cannot_attach_unselected_or_wrong_source_to_plan(selection):
    value, _, _, sources, _ = selection
    change = {
        "change": {"action": "update", "item_id": "it1", "target_id": "30", "content": "내용"},
        "candidate_ids": ["one"],
        "source_refs": ["src2"],
    }
    plan = ExperiencePlan.model_validate(
        {
            "status": "planned",
            "selected_candidate_ids": ["one"],
            "items": [change],
            "coverage": [
                {
                    "candidate_id": "one",
                    "source_ref": "src1",
                    "location": {"message_id": 1},
                    "status": "confirmed",
                }
            ],
        }
    )
    with pytest.raises(ValueError, match="근거"):
        plan.validate_evidence(value.candidates[:1], sources)
    with pytest.raises(ValueError, match="서버에서 확인한 선택"):
        plan.validate_evidence(value.candidates, sources)
    change["candidate_ids"] = ["two"]
    with pytest.raises(ValidationError, match="선택하지 않은"):
        ExperiencePlan.model_validate(
            {"status": "planned", "selected_candidate_ids": ["one"], "items": [change]}
        )


def test_all_selected_candidates_need_result_and_each_change_needs_evidence(selection):
    value, _, _, sources, _ = selection
    change = {
        "change": {"action": "update", "item_id": "it1", "target_id": "30", "content": "내용"},
        "candidate_ids": ["one"],
        "source_refs": ["src1"],
    }
    data = {
        "status": "planned",
        "selected_candidate_ids": ["one", "two"],
        "items": [change],
        "coverage": [
            {
                "candidate_id": f"{cid}",
                "source_ref": f"src{i}",
                "location": {"message_id": i},
                "status": "confirmed",
            }
            for i, cid in [(1, "one"), (2, "two")]
        ],
    }
    with pytest.raises(ValidationError, match="모든 후보"):
        ExperiencePlan.model_validate(data)
    change["candidate_ids"] = ["one", "two"]
    plan = ExperiencePlan.model_validate(data)
    with pytest.raises(ValueError, match="각 후보"):
        plan.validate_evidence(value.candidates, sources)


@pytest.mark.parametrize(
    "data",
    [
        {"status": "planned", "selected_candidate_ids": ["one"]},
        {"status": "needs_source", "selected_candidate_ids": ["one"]},
        {
            "status": "needs_source",
            "selected_candidate_ids": ["one"],
            "followup": {"reason": "다음 페이지 필요"},
        },
        {
            "status": "needs_clarification",
            "selected_candidate_ids": ["one"],
            "followup": {"reason": "대상 불명"},
        },
        {"status": "failed", "selected_candidate_ids": ["one"]},
        {
            "status": "no_change",
            "selected_candidate_ids": ["one"],
            "coverage": [{"candidate_id": "one", "location": {}, "status": "failed"}],
        },
    ],
)
def test_invalid_status_or_coverage_is_rejected(data):
    with pytest.raises(ValidationError):
        ExperiencePlan.model_validate(data)


def test_followup_can_specify_unread_range_or_question():
    lookup = ExperiencePlan.model_validate(
        {
            "status": "needs_source",
            "selected_candidate_ids": ["one"],
            "followup": {
                "reason": "다음 페이지를 읽어야 합니다",
                "ranges": [{"file_id": "f1", "page": 4}],
            },
        }
    )
    question = ExperiencePlan.model_validate(
        {
            "status": "needs_clarification",
            "selected_candidate_ids": ["one"],
            "followup": {"reason": "수치가 다릅니다", "question": "어느 수치가 맞나요?"},
        }
    )
    assert lookup.followup.ranges[0]["page"] == 4
    assert question.followup.question == "어느 수치가 맞나요?"


def test_default_category_without_content_is_allowed(selection):
    value, _, _, sources, _ = selection
    plan = ExperiencePlan.model_validate(
        {
            "status": "planned",
            "selected_candidate_ids": ["one"],
            "items": [
                {
                    "change": {
                        "action": "add",
                        "item_id": "category",
                        "parent_id": "20",
                        "section_kind": "TASK",
                    },
                    "candidate_ids": ["one"],
                    "source_refs": ["src1"],
                }
            ],
            "coverage": [
                {
                    "candidate_id": "one",
                    "source_ref": "src1",
                    "location": {"message_id": 1},
                    "status": "confirmed",
                }
            ],
        }
    )
    plan.validate_evidence(value.candidates[:1], sources)
    assert plan.items[0].change.content is None


def test_missing_or_falsified_coverage_is_rejected(selection):
    value, _, _, sources, _ = selection
    item = {
        "change": {"action": "update", "item_id": "i", "target_id": "30", "content": "결과"},
        "candidate_ids": ["one"],
        "source_refs": ["src1"],
    }
    data = {"status": "planned", "selected_candidate_ids": ["one"], "items": [item]}
    with pytest.raises(ValidationError, match="확인 범위"):
        ExperiencePlan.model_validate(data)
    data["coverage"] = [
        {
            "candidate_id": "one",
            "source_ref": "src1",
            "location": {"message_id": 999},
            "status": "confirmed",
        }
    ]
    with pytest.raises(ValueError, match="위치"):
        ExperiencePlan.model_validate(data).validate_evidence(value.candidates[:1], sources)
    data["coverage"] = [
        {"candidate_id": "one", "location": {"page": 3}, "status": "failed", "reason": "추출 실패"}
    ]
    with pytest.raises(ValueError, match="확인한 원문"):
        ExperiencePlan.model_validate(data).validate_evidence(value.candidates[:1], sources)
    data.update(
        status="no_change", items=[], skipped=[{"candidate_id": "one", "reason": "변경 없음"}]
    )
    with pytest.raises(ValidationError, match="no_change"):
        ExperiencePlan.model_validate(data)


def test_unconfirmed_source_cannot_be_used_as_change_evidence(selection):
    value, _, _, sources, _ = selection
    data = {
        "status": "planned",
        "selected_candidate_ids": ["one"],
        "items": [
            {
                "change": {
                    "action": "update",
                    "item_id": "i",
                    "target_id": "30",
                    "content": "내용",
                },
                "candidate_ids": ["one"],
                "source_refs": ["src1"],
            }
        ],
        "coverage": [
            {
                "candidate_id": "one",
                "source_ref": "src1",
                "location": {"message_id": 1},
                "status": "unconfirmed",
                "reason": "원문 확인 필요",
            }
        ],
    }
    with pytest.raises(ValueError, match="확인한 원문"):
        ExperiencePlan.model_validate(data).validate_evidence(value.candidates[:1], sources)


@pytest.mark.parametrize("status", ["failed", "unconfirmed"])
def test_no_change_requires_all_ranges_confirmed(selection, status):
    value, _, _, sources, _ = selection
    data = {
        "status": "no_change",
        "selected_candidate_ids": ["one"],
        "skipped": [{"candidate_id": "one", "reason": "변경 없음"}],
        "coverage": [
            {
                "candidate_id": "one",
                "source_ref": "src1",
                "location": {"message_id": 1},
                "status": status,
                "reason": "읽지 못함",
            }
        ],
    }
    with pytest.raises(ValidationError, match="no_change"):
        ExperiencePlan.model_validate(data)
    data["coverage"][0].update(status="confirmed", reason=None)
    ExperiencePlan.model_validate(data).validate_evidence(value.candidates[:1], sources)


def test_planned_change_and_nested_provenance_are_immutable(selection):
    from features.experience_agent.integrations.contracts import CommitUpdateItem

    value, _, _, sources, _ = selection
    original = CommitUpdateItem(
        item_id="i",
        target_id="30",
        content="내용",
        explicit_request={"message_id": "1", "quote": "원문"},
    )
    data = {
        "status": "planned",
        "selected_candidate_ids": ["one"],
        "items": [{"change": original, "candidate_ids": ["one"], "source_refs": ["src1"]}],
        "coverage": [
            {
                "candidate_id": "one",
                "source_ref": "src1",
                "location": {"message_id": 1},
                "status": "confirmed",
            }
        ],
        "followup": {
            "reason": "추가 확인",
            "ranges": [{"file_id": "f", "pages": [1, {"page": 2}]}],
        },
    }
    plan = ExperiencePlan.model_validate(data)
    plan.validate_evidence(value.candidates[:1], sources)
    original.content = "외부에서 바뀐 원본"
    assert plan.items[0].change.content == "내용"
    with pytest.raises(ValidationError):
        plan.items[0].change.content = ""
    with pytest.raises(ValidationError):
        plan.items[0].change.explicit_request.quote = "위조"
    with pytest.raises(TypeError):
        plan.coverage[0].location["message_id"] = 999
    with pytest.raises(TypeError):
        plan.followup.ranges[0]["pages"][1]["page"] = 99
    with pytest.raises(TypeError):
        plan.followup.ranges[0]["pages"].append(3)
    assert ExperiencePlan.model_validate_json(plan.model_dump_json()) == plan
    assert plan.model_copy(deep=True) == plan


def test_nested_location_remains_equal_to_original_json(selection):
    value, _, _, sources, _ = selection
    source = sources[0].model_copy(update={"location": {"pages": [1, {"page": 2}]}})
    plan = ExperiencePlan.model_validate(
        {
            "status": "no_change",
            "selected_candidate_ids": ["one"],
            "skipped": [{"candidate_id": "one", "reason": "이미 기록됨"}],
            "coverage": [
                {
                    "candidate_id": "one",
                    "source_ref": "src1",
                    "location": source.location,
                    "status": "confirmed",
                }
            ],
        }
    )
    plan.validate_evidence(value.candidates[:1], (source,))
