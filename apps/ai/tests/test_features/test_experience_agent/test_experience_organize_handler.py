"""프로그램 설명: 선택 원문 기반 경험 정리 핸들러 검증

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 선택 원문·정책·변경안 검증 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
"""

from dataclasses import replace
from uuid import uuid4

import pytest

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import DraftState, SourceEvidence
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolDispatchError, ToolExecutionContext
from features.experience_agent.tools.experience_organize.planning.planning import (
    build_selected_organize_handler,
)


@pytest.fixture
def context():
    request = ContextRequest(
        user_id="98",
        activity_id="20",
        session_id=uuid4(),
        request_id=uuid4(),
        message_id=1,
        user_message="정리해줘",
    )
    activity = CurrentActivity(
        user_id="98", activity_id="20", name="인턴", activity_version=3, map_version=5
    )
    evidence = SourceEvidence(
        source_id="selection:s:1",
        kind="file",
        text="검수 자동화",
        location={
            "selection_id": str(uuid4()),
            "candidate_id": "two",
            "source_ref": "file:1",
            "start": 7,
            "end": 13,
        },
    )
    return ToolExecutionContext(
        request=request,
        activity=activity,
        tool_call_id="call",
        sources=(evidence,),
        draft=DraftState(),
    )


def plan_for(value, *, content=None):
    source = value.sources[0]
    return {
        "status": "planned",
        "selected_candidate_ids": ["two"],
        "items": [
            {
                "change": {
                    "item_id": "it1",
                    "action": "update",
                    "target_id": "30",
                    "content": content or source.text,
                },
                "candidate_ids": ["two"],
                "source_refs": [source.source_id],
            }
        ],
        "coverage": [
            {
                "candidate_id": "two",
                "source_ref": source.source_id,
                "location": source.location,
                "status": "confirmed",
            }
        ],
    }


@pytest.mark.asyncio
async def test_handler_uses_only_selected_evidence_and_stages_validated_plan(context):
    seen = []

    async def planner(value):
        seen.append(value)
        return plan_for(value)

    async def policy(plan, ctx):
        return ctx.activity.activity_id == "20" and plan.items[0].change.target_id == "30"

    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(planner, policy)}
    )
    result = await registry.execute(
        "experience_organize", {"instruction": "정리", "source_refs": ["selection:s:1"]}, context
    )
    assert len(seen) == 1 and seen[0].sources == context.sources
    assert [c.candidate_id for c in seen[0].candidates] == ["two"]
    assert result.draft.version == 1 and result.draft.items[0]["content"] == "검수 자동화"
    assert result.draft.items[0]["source_refs"] == ["selection:s:1"]


@pytest.mark.asyncio
async def test_handler_rejects_invented_content_and_map_policy(context):
    async def invented(value):
        return plan_for(value, content="매출 100억")

    async def valid(plan, ctx):
        return True

    handler = build_selected_organize_handler(invented, valid)
    registry = ToolRegistry({"experience_organize": handler})
    with pytest.raises(ToolDispatchError, match="원문과 일치"):
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": ["selection:s:1"]},
            context,
        )

    async def planner(value):
        return plan_for(value)

    async def invalid(plan, ctx):
        return False

    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(planner, invalid)}
    )
    with pytest.raises(ToolDispatchError, match="템플릿"):
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": ["selection:s:1"]},
            context,
        )


@pytest.mark.asyncio
async def test_handler_defends_staged_text_even_with_an_untrusted_planner(context):
    draft = DraftState(
        version=1,
        items=(
            {
                "item_id": "old",
                "action": "update",
                "target_id": "30",
                "content": "8% 개선",
            },
        ),
    )
    context = replace(context, draft=draft)

    async def policy(plan, ctx):
        return True

    async def wrong(value):
        return plan_for(value, content="검수 자동화")

    handler = build_selected_organize_handler(wrong, policy)
    registry = ToolRegistry({"experience_organize": handler})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": ["selection:s:1"]},
            context,
        )
    assert error.value.code == "draft_content_removed"
    assert context.draft == draft

    async def correct(value):
        return plan_for(value, content="8% 개선 / 검수 자동화")

    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(correct, policy)}
    )
    result = await registry.execute(
        "experience_organize", {"instruction": "정리", "source_refs": ["selection:s:1"]}, context
    )
    assert result.draft.items[0]["content"] == "8% 개선 / 검수 자동화"


@pytest.mark.parametrize("amount", ["1-8%", "1%-8%", "1% - 8%"])
@pytest.mark.asyncio
async def test_handler_does_not_replace_negative_number_with_positive_range(context, amount):
    source = context.sources[0].model_copy(update={"text": f"검수 자동화로 {amount} 개선"})
    draft = DraftState(
        version=1,
        items=(
            {
                "item_id": "old",
                "action": "update",
                "target_id": "30",
                "content": "-8%",
            },
        ),
    )
    context = replace(context, sources=(source,), draft=draft)

    async def planner(value):
        return plan_for(value, content=f"검수 자동화로 {amount} 개선")

    async def policy(plan, ctx):
        return True

    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(planner, policy)}
    )
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": [source.source_id]},
            context,
        )
    assert error.value.code == "draft_content_removed"
    assert context.draft.items[0]["content"] == "-8%"


@pytest.mark.asyncio
async def test_handler_rejects_unselected_original_source(context):
    async def planner(value):
        raise AssertionError("선택되지 않은 원문은 계획 모델에 전달하면 안 됩니다.")

    async def policy(plan, ctx):
        return True

    source = SourceEvidence(
        source_id="file:original", kind="file", text="선택하지 않은 경험", location={"page": 1}
    )
    modified = ToolExecutionContext(
        request=context.request,
        activity=context.activity,
        tool_call_id=context.tool_call_id,
        sources=(*context.sources, source),
        draft=context.draft,
    )
    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(planner, policy)}
    )
    with pytest.raises(ToolDispatchError, match="선택한 경험"):
        await registry.execute(
            "experience_organize",
            {"instruction": "정리", "source_refs": ["selection:s:1", "file:original"]},
            modified,
        )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status,followup",
    [
        ("failed", {"reason": "처리 실패"}),
        ("needs_source", {"reason": "원문 부족", "source_refs": ["selection:s:1"]}),
        ("needs_clarification", {"reason": "확인 필요", "question": "어떤 경험인가요?"}),
    ],
)
async def test_incomplete_plan_never_changes_draft(context, status, followup):
    async def planner(value):
        return {**plan_for(value), "status": status, "followup": followup}

    async def policy(plan, ctx):
        return True

    registry = ToolRegistry(
        {"experience_organize": build_selected_organize_handler(planner, policy)}
    )
    result = await registry.execute(
        "experience_organize", {"instruction": "정리", "source_refs": ["selection:s:1"]}, context
    )
    assert result.draft is None
    assert result.data["plan"]["status"] == status
