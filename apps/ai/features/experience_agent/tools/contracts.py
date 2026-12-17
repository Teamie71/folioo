"""프로그램 설명: 도구 입력·실행 범위·변경 결과의 공통 계약

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 인증 범위 주입과 도구 결과·상태 변경 형식 정의 [FO-247] |
"""

from dataclasses import dataclass

from pydantic import BaseModel, ConfigDict, Field, JsonValue

from features.experience_agent.context import ActiveWork, ContextRequest, CurrentActivity
from features.experience_agent.state import DraftState, SourceEvidence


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


class ToolResult(BaseModel):
    """도구가 반환할 원문·변경안만 허용하며 실행권·저장 성공 상태는 바꾸지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    data: dict[str, JsonValue] = Field(default_factory=dict)
    sources: tuple[SourceEvidence, ...] = ()
    draft: DraftState | None = None
    active_work: tuple[ActiveWork, ...] | None = None
    requires_input: bool = False


class ToolDispatchError(ValueError):
    """LLM에 원문이나 내부 예외를 노출하지 않고 구분 가능한 도구 오류만 전달한다."""

    def __init__(self, code: str, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(message)
