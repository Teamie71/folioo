"""프로그램 설명: 다음에 할 행동을 모델에게 물어 고르기

지금까지의 대화와 도구 결과를 모델에 보내 바로 답할지, 도구를 더 부를지 정한다.
실행에 필요한 연결 객체는 실행할 때만 전달하고 checkpoint에는 저장하지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2027.01.03

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 맵을 확인하지 않고 이미 바뀌었다고 답하면 다시 확인하도록 수정 [FO-256] |
| 2026.12.28 | 최진혁 | 답을 다시 만들 때만 실행 확인을 한 번 더 하도록 변경, 단계별 시간 기록 [FO-280] |
| 2027.01.02 | 이상우 | 맵 확인 및 누락된 경험 정리 여부를 함께 검사하고 재시도 제한 [FO-293] |
| 2027.01.03 | 이상우 | 변경안을 만들지 못하고 끝난 정리도 한 번 다시 시도 [FO-293] |
"""

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING

from langchain_core.messages import AIMessage, BaseMessage, SystemMessage, messages_to_dict
from langchain_core.runnables import Runnable

from features.experience_agent.agent.context import (
    AgentContext,
    ContextBudget,
    RecentTurn,
    TokenCounter,
    restore_tool_context,
)
from features.experience_agent.agent.state import AgentState
from features.experience_agent.agent.timing import measure
from features.experience_agent.config import AgentExecutionSettings
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.experience_organize.selection.selection_resume import (
    retryable_plan_reason,
)
from features.experience_agent.tools.intent import IntentModel, recent_excerpts

if TYPE_CHECKING:
    from features.experience_agent.agent.commit import MapCommitter
    from features.experience_agent.agent.progress import Progress

# 지난 일만 알려 주고 지금 맵의 내용은 보여 주지 않는 도구.
_PAST_ONLY_TOOLS = {"map_change_lookup", "conversation_lookup"}
MISSED_EXPERIENCE_NOTICE = (
    "방금 답은 전송하지 않았습니다. 정리할 경험이나 보완 정보를 빠뜨리지 않았는지 확인하세요. "
    "경험이면 사전 질문 없이 지금 experience_organize를 호출하세요. 이번 채팅의 경험은 "
    "current_message_source_id, 첨부는 해당 file_id를 함께 사용하세요. 여러 활동은 도구가 선택을 처리합니다. "
    "단순 조회, 저장 제외·보류, 무관한 말이면 저장하지 마세요."
)
ORGANIZE_FAILED_NOTICE = (
    "방금 답은 전송하지 않았습니다. 정리가 실패해 그 경험은 저장되지 않습니다. 사용자에게 고르게 하거나 허락을 "
    "구하지 말고, 거절 이유를 고쳐 experience_organize를 한 번 더 호출하세요."
)
# 사용자에게 물을 것 없이 다시 정리하면 되는 실패.
_RETRYABLE_ORGANIZE_ERRORS = {"invalid_plan", "candidate_extraction_failed"}
UNCHECKED_ANSWER_NOTICE = (
    "방금 답은 지금 맵을 확인하지 않은 답이라 사용자에게 보내지 않았습니다. 최근 대화에서 바꾼 문장과 지금 "
    "말한 문장은 다를 수 있습니다. 말한 대상을 experience_lookup으로 맵에서 찾아 요청을 처리하고, 맵에 없을 때만 "
    "없다고 답하세요. 무엇을 바꿀지 요청만으로 알 수 없으면 추측하지 말고 사용자에게 물어보세요."
)


class ExecutionStoppedError(RuntimeError):
    """LLM·도구의 내부 오류나 원문을 사용자에게 노출하지 않는 실행 종료 사유."""

    def __init__(self, code: str, message: str) -> None:
        self.code, self.message = code, message
        super().__init__(message)


@dataclass(frozen=True)
class AgentExecutionContext:
    """연결 객체와 실행권 검사는 요청별 runtime에만 보관한다."""

    model: Runnable
    tools: ToolRegistry
    base_context: AgentContext
    settings: AgentExecutionSettings
    count_tokens: TokenCounter
    guard: Callable[[], Awaitable[None]]
    # 없으면 변경안을 저장하지 않고 중단한다(Studio·테스트 기본값).
    committer: "MapCommitter | None" = None
    # 단계 진행 알림(SSE node_status). 없으면 알리지 않는다.
    progress: "Progress | None" = None
    # 맵을 확인하지 않은 답을 보내도 되는지 판단한다. 없으면 확인하지 않는다.
    intent: IntentModel | None = None
    recent_turns: tuple[RecentTurn, ...] = ()

    @property
    def budget(self) -> ContextBudget:
        return build_context_budget(self.settings, self.tools)


def build_context_budget(settings: AgentExecutionSettings, tools: ToolRegistry) -> ContextBudget:
    """도구 스키마와 출력 예산을 모든 모델 호출에서 동일하게 확보한다."""
    schemas = tools.sdk_schemas()
    reserve = len(json.dumps(schemas, ensure_ascii=False).encode("utf-8")) + 256 if schemas else 0
    return ContextBudget(
        model_context_tokens=settings.context_tokens,
        reserved_output_tokens=settings.output_tokens,
        reserved_tool_tokens=reserve,
    )


async def _ask_model(messages: list[BaseMessage], execution: AgentExecutionContext) -> AIMessage:
    """모델을 한 번 부르고 내부 오류를 숨긴 채 형식이 올바른 응답만 돌려준다."""
    try:
        with measure("model"):
            response = await execution.model.ainvoke(messages)
    except TimeoutError:
        raise
    except Exception:
        raise ExecutionStoppedError(
            "model_failed", "AI 응답을 받지 못했습니다. 다시 요청해 주세요."
        ) from None
    await execution.guard()
    if not isinstance(response, AIMessage) or response.invalid_tool_calls:
        raise ExecutionStoppedError(
            "invalid_model_response", "AI 응답 형식을 확인하지 못했습니다. 다시 요청해 주세요."
        )
    return response


def _organize_failed(state: AgentState) -> bool:
    """마지막 정리가 다시 시도하면 되는 이유로 실패했는지 확인한다.

    다른 편집의 변경안이 있으면 정리가 마지막 도구일 때만 본다. 실패한 뒤 직접 고쳐 넣었을 수 있다.
    """
    tools = [message["data"] for message in state.tool_messages if message["type"] == "tool"]
    if state.draft.items:
        tools = tools[-1:]
    results = [
        json.loads(data["content"]) for data in tools if data.get("name") == "experience_organize"
    ]
    return bool(results) and (
        results[-1].get("code") in _RETRYABLE_ORGANIZE_ERRORS
        or retryable_plan_reason(results[-1]) is not None
    )


async def _retry_notice(
    state: AgentState, execution: AgentExecutionContext, response: AIMessage
) -> str | None:
    """변경 도구 없이 끝내려는 답만 확인한다. 같은 요청의 조회가 이어져도 재시도는 한 번이다."""
    if response.tool_calls or not response.text.strip():
        return None
    # 도구 호출을 남기지 않은 모델 응답이 이전에 있었다면 이미 한 번 돌려보낸 요청이다.
    first_time = state.model_calls <= 1 + sum(m["type"] == "ai" for m in state.tool_messages)
    if first_time and _organize_failed(state):
        return ORGANIZE_FAILED_NOTICE
    if execution.intent is None or state.draft.items:
        return None
    used = [m["data"].get("name") for m in state.tool_messages if m["type"] == "tool"]
    enabled = execution.tools.enabled_names
    check_map = (
        execution.recent_turns
        and "block_edit" in enabled
        and len(used) <= 1
        and _PAST_ONLY_TOOLS.issuperset(used)
    )
    check_experience = (
        "experience_organize" in enabled
        and not {"experience_organize", "block_edit"}.intersection(used)
        and first_time
    )
    if not check_map and not check_experience:
        return None
    with measure("answer_check"):
        verdict = await execution.intent.judge_answer(
            {
                "recent_conversation": recent_excerpts(execution.recent_turns),
                "user_message": state.request.user_message,
                "attachments": [item.filename for item in state.request.attachments],
                "answer": str(response.text),
            }
        )
    if verdict and check_experience and verdict.needs_organize:
        return MISSED_EXPERIENCE_NOTICE
    if verdict and check_map and verdict.needs_map_check:
        return UNCHECKED_ANSWER_NOTICE
    return None


async def invoke_agent(state: AgentState, execution: AgentExecutionContext) -> dict:
    """서버 지침과 복구한 도구 교환을 모델에 전달하고 호출 또는 최종 답변만 돌려준다."""
    await execution.guard()
    context = restore_tool_context(
        execution.base_context,
        state.tool_messages,
        budget=execution.budget,
        count_tokens=execution.count_tokens,
    )
    messages = list(context.messages)
    response = await _ask_model(messages, execution)
    retried: dict[str, int] = {}
    if notice := await _retry_notice(state, execution, response):
        retry = [*messages, response, SystemMessage(content=notice)]
        if execution.count_tokens(retry) <= execution.budget.input_limit:
            await execution.guard()
            # 다시 도구 없이 답하면 되묻는 말일 수 있어 그대로 보낸다.
            response = await _ask_model(retry, execution)
            retried = {"model_calls": state.model_calls + 1}
    if response.tool_calls:
        values = [*state.tool_messages, *messages_to_dict([response])]
        # SDK의 잘못된 ID·중복 호출도 실행 전 상태 검증으로 차단한다.
        candidate = AgentState.model_validate(
            {**state.checkpoint_values(), "tool_messages": values}
        )
        return {"tool_messages": candidate.checkpoint_values()["tool_messages"], **retried}
    text = str(response.text).strip()
    if not text:
        raise ExecutionStoppedError(
            "empty_model_response", "답변을 생성하지 못했습니다. 다시 요청해 주세요."
        )
    return {"final_responses": [text], **retried}
