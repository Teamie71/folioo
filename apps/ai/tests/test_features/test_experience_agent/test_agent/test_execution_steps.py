"""프로그램 설명: 실행 확인 횟수와 멈추는 시점, 단계별 시간 로그 검증

작성자: 최진혁
최초 작성일: 2026.12.28
"""

import logging

import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.contracts import ToolResult
from tests.test_features.test_experience_agent.fake_intent import FakeIntent
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
    new_turn,
)


def lookup_call(call_id: str = "call_1") -> AIMessage:
    args = {"action": "read_activity", "activity_id": "200"}
    return AIMessage(
        content="", tool_calls=[{"id": call_id, "name": "experience_lookup", "args": args}]
    )


def lookup_tools(before=None) -> ToolRegistry:
    async def lookup(arguments, context):
        if before is not None:
            await before()
        return ToolResult(data={"blocks": []})

    async def edit(arguments, context):
        raise AssertionError("이 검증에서는 수정하지 않는다")

    return ToolRegistry({"experience_lookup": lookup, "block_edit": edit})


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("answers", "checks"),
    [
        # AI 호출 앞뒤와 완료 직전.
        ([AIMessage(content="답변")], 3),
        # 도구 앞뒤와 두 번째 AI 호출 앞뒤가 더해진다.
        ([lookup_call(), AIMessage(content="답변")], 7),
    ],
)
async def test_execution_is_checked_only_around_outside_calls(
    open_saver, repo, user_id, answers, checks
):
    maps = MemoryMapReader(user_id)
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo, maps, saver, model=ScriptedModel(answers), tools=lookup_tools()
        )
        result = await runtime.run(await new_turn(repo, user_id))
    assert result.status == "completed" and maps.checks == checks


@pytest.mark.asyncio
@pytest.mark.parametrize("moment", ["before_model", "after_model", "during_tool", "answer_check"])
async def test_stop_request_ends_before_the_next_ai_or_tool_call(
    open_saver, repo, user_id, monkeypatch, moment
):
    """확인을 줄여도 중지한 뒤에는 AI·도구를 더 부르지 않고 완료하지 않는다."""
    first = await new_turn(repo, user_id, "안녕")
    turn = await new_turn(repo, user_id, "다시 확인해줘")
    tool_calls = []

    async def stop():
        await repo.requests.request_cancellation(user_id, str(turn.request_id))

    async def in_tool():
        tool_calls.append(1)
        if moment == "during_tool":
            await stop()

    async def call_tool():
        if moment == "after_model":
            await stop()
        return lookup_call()

    class StoppingIntent(FakeIntent):
        async def judge_answer(self, payload):
            await stop()
            return await super().judge_answer(payload)

    answer_check = moment == "answer_check"
    second = [AIMessage(content="이미 했어요")] if answer_check else [call_tool]
    model = ScriptedModel([AIMessage(content="안녕하세요"), *second])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=model,
            tools=lookup_tools(in_tool),
            intent=StoppingIntent(needs_map_check=True) if answer_check else None,
        )
        await runtime.run(first)
        if moment == "before_model":
            original = repo.requests.set_base_versions

            async def stop_after_start(*args, **kwargs):
                saved = await original(*args, **kwargs)
                await stop()
                return saved

            monkeypatch.setattr(repo.requests, "set_base_versions", stop_after_start)
        result = await runtime.run(turn)
    assert result.status == "failed" and result.request.error["code"] == "cancelled"
    assert len(model.calls) == (1 if moment == "before_model" else 2)
    assert len(tool_calls) == (1 if moment == "during_tool" else 0)


@pytest.mark.asyncio
@pytest.mark.parametrize("fails", [False, True])
async def test_step_times_are_logged_once_without_user_text(
    open_saver, repo, user_id, caplog, fails
):
    turn = await new_turn(repo, user_id, "사용자가 쓴 비밀 문장")
    last = RuntimeError("오류") if fails else AIMessage(content="AI가 만든 답변")
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([lookup_call(), last]),
            tools=lookup_tools(),
        )
        with caplog.at_level(logging.INFO, logger="features.experience_agent.agent.timing"):
            await runtime.run(turn)
    (line,) = [r.getMessage() for r in caplog.records if r.name.endswith("agent.timing")]
    assert str(turn.request_id) in line and "total=" in line and "other=" in line
    assert "/2회" in line.split("model=")[1].split(",")[0]
    assert "experience_lookup=" in line and "check=" in line
    assert "비밀 문장" not in line and "만든 답변" not in line


@pytest.mark.asyncio
async def test_unregistered_tool_name_is_not_logged(open_saver, repo, user_id, caplog):
    """도구 이름은 모델이 지으므로 사용자 글이 섞여도 로그에 남기지 않는다."""
    call = AIMessage(content="", tool_calls=[{"id": "call_1", "name": "비밀 문장", "args": {}}])
    async with open_saver() as (_, saver):
        runtime = AgentRuntime(
            repo,
            MemoryMapReader(user_id),
            saver,
            model=ScriptedModel([call, AIMessage(content="답변")]),
            tools=lookup_tools(),
        )
        with caplog.at_level(logging.INFO, logger="features.experience_agent.agent.timing"):
            result = await runtime.run(await new_turn(repo, user_id))
    assert result.status == "completed"
    assert "unknown_tool=" in caplog.text and "비밀 문장" not in caplog.text


@pytest.mark.asyncio
async def test_session_removed_at_start_keeps_deleted_reason(
    open_saver, repo, user_id, monkeypatch
):
    """시작 직후 세션이 없어지면 일반 오류가 아니라 활동 삭제로 알리고 AI를 부르지 않는다."""
    turn = await new_turn(repo, user_id)
    original = repo.requests.set_base_versions

    async def no_session(*args, **kwargs):
        return None

    async def remove_after_start(*args, **kwargs):
        saved = await original(*args, **kwargs)
        monkeypatch.setattr(repo.sessions, "get_session", no_session)
        return saved

    monkeypatch.setattr(repo.requests, "set_base_versions", remove_after_start)
    model = ScriptedModel([])
    async with open_saver() as (_, saver):
        result = await AgentRuntime(repo, MemoryMapReader(user_id), saver, model=model).run(turn)
    assert result.status == "failed" and result.code == "activity_deleted"
    assert model.calls == []
