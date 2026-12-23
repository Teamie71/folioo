"""프로그램 설명: 모든 도구가 함께 쓰는 입력·실행 정보·결과의 형식

사용자·활동 같은 값은 서버가 확인한 것만 전달하고, 모델이 직접 넣지 못하게 한다.

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 가리키는 말을 풀 수 있도록 최근 대화 전달 [FO-256] |
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass, field

from pydantic import BaseModel, ConfigDict, Field, JsonValue

from features.experience_agent.agent.context import (
    ActiveWork,
    ContextRequest,
    CurrentActivity,
    RecentTurn,
)
from features.experience_agent.agent.state import DraftState, SourceEvidence


class ToolInput(BaseModel):
    """LLM이 사용자·실행권 같은 숨겨진 값을 추가하지 못하도록 제한한다."""

    model_config = ConfigDict(extra="forbid", frozen=True)


@dataclass(frozen=True)
class ToolExecutionContext:
    """서버가 확인한 소속과 현재 작업의 복사본. 실행 키는 모델 입력이 아니다."""

    request: ContextRequest
    activity: CurrentActivity
    tool_call_id: str
    sources: tuple[SourceEvidence, ...]
    draft: DraftState
    # 이번 요청에서 이미 실행한 도구별 횟수. 도구별 조회 한도에 쓴다.
    call_counts: Mapping[str, int] = field(default_factory=dict)
    # 결과를 더해도 다음 모델 호출의 입력 한도 안인지 확인한다. 두 번째 값은 비워 둘 비율이다.
    # 없으면 확인하지 않는다.
    fits: "Callable[[ToolResult, float], bool] | None" = None
    # "그거"처럼 앞 대화를 가리키는 말을 풀 때 쓰는 최근 대화. 오래된 것부터 담는다.
    recent_turns: tuple[RecentTurn, ...] = ()


class ToolResult(BaseModel):
    """도구가 반환할 원문·변경안만 허용하며 실행권·저장 성공 상태는 바꾸지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    data: dict[str, JsonValue] = Field(default_factory=dict)
    sources: tuple[SourceEvidence, ...] = ()
    draft: DraftState | None = None
    active_work: tuple[ActiveWork, ...] | None = None
    requires_input: bool = False
    # False면 원문은 실행 상태에만 남기고 모델에는 출처 ID·종류만 보낸다(모델이 다시 읽을 필요 없는 원문).
    sources_in_message: bool = True


class ToolDispatchError(ValueError):
    """LLM에 원문이나 내부 예외를 노출하지 않고 구분 가능한 도구 오류만 전달한다."""

    def __init__(self, code: str, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(message)
