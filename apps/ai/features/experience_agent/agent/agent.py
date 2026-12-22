"""프로그램 설명: 메인 에이전트의 행동 선택

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 메인 모델 호출·도구 교환 복원·직접 답변 처리 [FO-247] |
| 2026.12.21 | 최진혁 | 실행 문맥에 맵 저장 연결(committer) 추가 [FO-252] |
| 2026.12.21 | 최진혁 | 실행 문맥에 단계 진행 알림(progress) 추가 [FO-252] |

## 역할

Context와 도구 결과를 읽고 직접 답변·추가 조회·변경안 작성·사용자 질문을 선택한다.
등록된 여섯 도구를 사용하며 저장 성공을 확인한 뒤 반영 완료를 안내한다.

## 구현 상태

실행 의존성은 LangGraph runtime context로 주입하며 checkpoint에는 저장하지 않는다.
"""

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING

from langchain_core.messages import AIMessage, messages_to_dict
from langchain_core.runnables import Runnable

from features.experience_agent.agent.context import (
    AgentContext,
    ContextBudget,
    TokenCounter,
    restore_tool_context,
)
from features.experience_agent.agent.state import AgentState
from features.experience_agent.config import AgentExecutionSettings
from features.experience_agent.tools import ToolRegistry

if TYPE_CHECKING:
    from features.experience_agent.agent.commit import MapCommitter
    from features.experience_agent.agent.progress import Progress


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


async def invoke_agent(state: AgentState, execution: AgentExecutionContext) -> dict:
    """서버 지침과 복구한 도구 교환을 모델에 전달하고 호출 또는 최종 답변만 돌려준다."""
    await execution.guard()
    context = restore_tool_context(
        execution.base_context,
        state.tool_messages,
        budget=execution.budget,
        count_tokens=execution.count_tokens,
    )
    try:
        response = await execution.model.ainvoke(list(context.messages))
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
    if response.tool_calls:
        values = [*state.tool_messages, *messages_to_dict([response])]
        # SDK의 잘못된 ID·중복 호출도 실행 전 상태 검증으로 차단한다.
        candidate = AgentState.model_validate(
            {**state.checkpoint_values(), "tool_messages": values}
        )
        return {"tool_messages": candidate.checkpoint_values()["tool_messages"]}
    text = str(response.text).strip()
    if not text:
        raise ExecutionStoppedError(
            "empty_model_response", "답변을 생성하지 못했습니다. 다시 요청해 주세요."
        )
    return {"final_responses": [text]}
