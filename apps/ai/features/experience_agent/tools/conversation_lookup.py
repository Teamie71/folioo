"""프로그램 설명: 대화 조회 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 등록용 입력 계약 정의 [FO-247] |

## 역할

Context에 없는 과거 발언을 검색하고 필요한 턴·구간을 읽을 위치다.
출처를 함께 반환하며 과거 AI 답변을 사용자 경험의 사실 근거로 사용하지 않는다.

## 구현 상태

도구 설명·입력 스키마를 정의한다. 실제 기능 핸들러 연결은 후속 작업이다.
"""

from typing import Literal, Self
from uuid import UUID

from pydantic import Field, model_validator

from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.tools.contracts import ToolInput


class ConversationLookupInput(ToolInput):
    """과거 사용자 발언 검색·구간 읽기. AI 원문은 지정 턴 조회에서만 제공한다."""

    action: Literal["search", "read", "read_turns"]
    activity_id: BigintId | None = None
    query: str | None = None
    request_ids: tuple[UUID, ...] = Field(default=(), max_length=20)
    cursor: str | None = None
    limit: int = Field(default=20, ge=1, le=50)

    @model_validator(mode="after")
    def require_query(self) -> Self:
        if self.action == "search" and not (self.query and self.query.strip()):
            raise ValueError("검색어가 필요합니다.")
        if self.action == "read_turns" and not self.request_ids:
            raise ValueError("특정 턴의 요청 ID가 필요합니다.")
        return self
