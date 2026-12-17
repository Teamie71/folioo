"""프로그램 설명: 경험정리 조회 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 등록용 입력 계약 정의 [FO-247] |

## 역할

현재 저장된 경험 검색·활동 읽기·블록 읽기를 구현할 위치다.
대상과 위치·버전을 읽어 반환하며 변경안을 생성하거나 맵을 저장하지 않는다.

## 구현 상태

도구 설명·입력 스키마를 정의한다. 실제 기능 핸들러 연결은 후속 작업이다.
"""

from typing import Literal, Self

from pydantic import Field, model_validator

from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.tools.contracts import ToolInput


class ExperienceLookupInput(ToolInput):
    """현재 저장된 경험을 검색하거나 활동·블록을 읽는다."""

    action: Literal["search", "read_activity", "read_block"]
    query: str | None = None
    activity_id: BigintId | None = None
    block_id: BigintId | None = None
    include_children: bool = True
    limit: int = Field(default=20, ge=1, le=50)
    cursor: str | None = None

    @model_validator(mode="after")
    def require_target(self) -> Self:
        if self.action == "read_block" and self.block_id is None:
            raise ValueError("블록 읽기에는 block_id가 필요합니다.")
        return self
