"""프로그램 설명: 변경 이력 조회 도구의 입력 형식

최근 이력(history) 또는 특정 요청의 저장 결과(read_result)를 고른다.

작성자: 최진혁
최초 작성일: 2026.12.15
"""

from typing import Literal, Self
from uuid import UUID

from pydantic import Field, model_validator

from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.tools.contracts import ToolInput


class MapChangeLookupInput(ToolInput):
    """실제 반영 이력과 특정 요청의 저장 결과를 조회한다."""

    action: Literal["history", "read_result"]
    activity_id: BigintId | None = None
    request_id: UUID | None = None
    cursor: str | None = None
    limit: int = Field(default=20, ge=1, le=50)

    @model_validator(mode="after")
    def require_request(self) -> Self:
        if self.action == "read_result" and self.request_id is None:
            raise ValueError("반영 결과를 확인할 요청 ID가 필요합니다.")
        if self.action == "history" and self.request_id is not None:
            raise ValueError("특정 요청은 read_result로 조회해 주세요.")
        return self
