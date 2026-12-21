"""프로그램 설명: 변경 조회 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 등록용 입력 계약 정의 [FO-247] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/map_change_lookup.py`에서 `tools/map_change_lookup/tool.py`로 이동 [FO-252] |
| 2026.12.22 | 최진혁 | 소유자 범위 저장 이력·결과 조회 연결 [FO-254] |

## 역할

실제 저장된 반영 이력과 특정 요청의 반영 결과를 조회할 위치다.
저장 전 변경안과 저장된 이력을 구분하고 과거 반영 결과를 현재 맵 상태로 단정하지 않는다.

## 구현 상태

메인 서버 커밋 원장을 읽는다. 오래된 기록 중 활동 ID가 없는 항목은 활동별 이력에서 제외된다.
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
