"""프로그램 설명: 여섯 도구의 SDK 스키마·입력·실행 범위 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 활동·원문 참조 보완 회귀 검증 [FO-253] |
| 2026.12.17 | 최진혁 | 미구현 도구 차단·입력 검증·사용자 원문 근거 검사 [FO-247] |
| 2026.12.18 | 최진혁 | experience_lookup 검색 입력 필수값 반영 [FO-250] |
| 2026.12.19 | 최진혁 | 숫자 ID 칸에 이름을 넣었을 때 이름 입력 항목 안내 검증 [FO-250] |
| 2026.12.19 | 최진혁 | conversation_lookup 입력(search·read) 변경 반영 [FO-251] |
"""

from uuid import uuid4

import pytest
from pydantic import ValidationError

from features.experience_agent.agent.context import ContextRequest, CurrentActivity
from features.experience_agent.agent.state import DraftState, SourceEvidence
from features.experience_agent.tools import TOOL_DEFINITIONS, ToolRegistry
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)


@pytest.fixture
def tool_context():
    request = ContextRequest(
        user_id="85",
        session_id=uuid4(),
        activity_id="200",
        request_id=uuid4(),
        message_id=123,
        user_message="활동 이름을 인턴 경험으로 바꿔줘",
    )
    return ToolExecutionContext(
        request=request,
        activity=CurrentActivity(
            user_id="85", activity_id="200", name="인턴", activity_version=7, map_version=42
        ),
        tool_call_id="call_1",
        sources=(),
        draft=DraftState(),
    )


def test_all_six_schemas_are_valid_but_not_enabled_by_default():
    schemas = [item.sdk_schema() for item in TOOL_DEFINITIONS]
    assert len(schemas) == 6
    assert len({item["function"]["name"] for item in schemas}) == 6
    for schema in schemas:
        properties = schema["function"]["parameters"]["properties"]
        assert "user_id" not in properties and "owner_token" not in properties
        assert schema["function"]["parameters"]["additionalProperties"] is False
    assert ToolRegistry().sdk_schemas() == []
    with pytest.raises(ValueError):
        ToolRegistry({"unregistered": lambda: None})


@pytest.mark.asyncio
async def test_only_enabled_handler_runs_with_server_scope(tool_context):
    calls = []

    async def handler(arguments, context):
        calls.append((arguments.action, context.request.user_id, context.tool_call_id))
        return ToolResult(data={"files": []})

    registry = ToolRegistry({"file_lookup": handler})
    assert [schema["function"]["name"] for schema in registry.sdk_schemas()] == ["file_lookup"]
    result = await registry.execute("file_lookup", {"action": "search"}, tool_context)
    assert result.data == {"files": []}
    assert calls == [("search", "85", "call_1")]
    with pytest.raises(ToolDispatchError, match="사용할 수 없는"):
        await registry.execute("block_edit", {"action": "delete"}, tool_context)
    with pytest.raises(ToolDispatchError, match="입력"):
        await registry.execute("file_lookup", {"action": "search", "user_id": "999"}, tool_context)
    assert len(calls) == 1


@pytest.mark.parametrize(
    "name, arguments",
    [
        ("experience_lookup", {"action": "read_block"}),
        ("conversation_lookup", {"action": "read"}),
        ("conversation_lookup", {"action": "search", "query": "성과", "scope": "activity"}),
        ("conversation_lookup", {"action": "search", "query": " "}),
        ("file_lookup", {"action": "read"}),
        (
            "file_lookup",
            {"action": "read", "file_id": str(uuid4()), "page_start": 3, "page_end": 1},
        ),
        (
            "file_lookup",
            {"action": "read", "file_id": str(uuid4()), "page_start": 1, "unit_start": 1},
        ),
        ("experience_organize", {"instruction": "정리해줘", "source_refs": []}),
        ("block_edit", {"action": "delete", "target_id": "300"}),
        (
            "block_edit",
            {
                "action": "revise_draft",
                "expected_draft_version": 1,
                "remove_item_ids": ["it_1", "it_1"],
                "reason": "중복",
            },
        ),
        ("map_change_lookup", {"action": "read_result"}),
    ],
)
def test_invalid_arguments_are_rejected(name, arguments):
    definition = next(item for item in TOOL_DEFINITIONS if item.name == name)
    with pytest.raises(ValidationError):
        definition.input_model.model_validate(arguments)


@pytest.mark.asyncio
async def test_explicit_request_is_bound_to_current_original(tool_context):
    calls = []

    async def handler(arguments, context):
        calls.append(arguments)
        return ToolResult()

    registry = ToolRegistry({"block_edit": handler})
    values = {
        "action": "rename_activity",
        "target_id": "200",
        "content": "인턴 경험",
        "explicit_request": {"message_id": "123", "quote": "활동 이름을 인턴 경험으로 바꿔줘"},
    }
    await registry.execute("block_edit", values, tool_context)
    for changes in (
        {"target_id": "201"},
        {"explicit_request": {"message_id": "124", "quote": "활동 이름을 인턴 경험으로 바꿔줘"}},
        {"explicit_request": {"message_id": "123", "quote": "삭제해줘"}},
    ):
        with pytest.raises(ToolDispatchError):
            await registry.execute("block_edit", {**values, **changes}, tool_context)
    assert len(calls) == 1


@pytest.mark.asyncio
async def test_unknown_sources_and_lookup_draft_changes_are_rejected(tool_context):
    async def handler(arguments, context):
        return ToolResult(draft=DraftState(version=1, items=({"item_id": "it_1"},)))

    registry = ToolRegistry({"experience_organize": handler, "experience_lookup": handler})
    with pytest.raises(ToolDispatchError, match="원문"):
        await registry.execute(
            "experience_organize", {"instruction": "정리", "source_refs": ["unknown"]}, tool_context
        )
    with pytest.raises(ValueError, match="조회 도구"):
        await registry.execute(
            "experience_lookup", {"action": "search", "query": "성과"}, tool_context
        )


@pytest.mark.asyncio
async def test_organize_can_use_confirmed_source(tool_context):
    from dataclasses import replace

    source = SourceEvidence(
        source_id="src_1", kind="message", text="처리 시간 단축", location={"message_id": 123}
    )
    context = replace(tool_context, sources=(source,))

    async def handler(arguments, context):
        assert arguments.source_refs == ("src_1",)
        return ToolResult(data={"status": "planned"})

    result = await ToolRegistry({"experience_organize": handler}).execute(
        "experience_organize", {"instruction": "정리", "source_refs": ["src_1"]}, context
    )
    assert result.data == {"status": "planned"}


@pytest.mark.asyncio
async def test_missing_category_parent_and_current_source_are_filled_from_server(tool_context):
    """모델이 생략한 현재 활동·원문은 서버에서 확인된 값만 보완한다."""
    from dataclasses import replace

    source = SourceEvidence(
        source_id="message:123",
        kind="message",
        text=tool_context.request.user_message,
        location={"message_id": 123},
    )
    context = replace(tool_context, sources=(source,))
    seen = []

    async def handler(arguments, _):
        seen.append(arguments)
        return ToolResult()

    registry = ToolRegistry({"experience_organize": handler, "block_edit": handler})
    await registry.execute(
        "experience_organize", {"instruction": "정리", "source_refs": []}, context
    )
    await registry.execute(
        "block_edit",
        {
            "action": "create_category",
            "content": "협업",
            "explicit_request": {
                "message_id": "123",
                "quote": tool_context.request.user_message,
            },
        },
        context,
    )
    assert seen[0].source_refs == ("message:123",)
    assert seen[1].parent_id == "200"
    previous_request = tool_context.request.model_copy(
        update={"user_message": "지난 대화를 정리해줘"}
    )
    previous_source = SourceEvidence(
        source_id="message:123",
        kind="message",
        text="지난 대화를 정리해줘",
        location={"message_id": 123},
    )
    previous_context = replace(context, request=previous_request, sources=(previous_source,))
    with pytest.raises(ToolDispatchError):
        await registry.execute(
            "experience_organize", {"instruction": "정리", "source_refs": []}, previous_context
        )
    with pytest.raises(ToolDispatchError):
        await registry.execute(
            "experience_organize", {"instruction": "정리", "source_refs": []}, tool_context
        )
    with pytest.raises(ToolDispatchError):
        await registry.execute(
            "block_edit",
            {
                "action": "create_category",
                "parent_id": "201",
                "content": "협업",
                "explicit_request": {
                    "message_id": "123",
                    "quote": tool_context.request.user_message,
                },
            },
            context,
        )


@pytest.mark.asyncio
async def test_name_in_id_field_tells_how_to_get_the_id():
    """그룹·활동 이름을 ID 칸에 넣으면 검색으로 ID를 얻으라고 안내하고 입력값은 되돌려 보내지 않는다."""
    registry = ToolRegistry({"experience_lookup": lambda arguments, ctx: None})
    with pytest.raises(ToolDispatchError) as error:
        await registry.execute(
            "experience_lookup", {"action": "search", "query": "보험", "group_id": "삼성화재"}, None
        )
    message = error.value.message
    assert "group_id: 숫자 ID여야 합니다" in message and "group_name" in message
    assert "삼성화재" not in message
