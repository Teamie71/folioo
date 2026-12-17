"""프로그램 설명: 파일 조회 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 입력 계약·py-zerox 추출 모델 방침 정의 [FO-247] |

## 역할

첨부 찾기·원본 조회·추출·추출 원문 보관·검색·읽기를 연결할 위치다.
원본은 메인 서버·GCS가 보관하고, 읽은 범위·실패 범위·출처를 구분해 반환한다.
VLM 추출은 py-zerox + Gemini 3.1 Flash Lite를 사용하고 파서 경로는 별도로 유지한다.

## 구현 상태

도구 설명·입력 스키마를 정의한다. 실제 추출·저장 핸들러 연결은 FO-248 후속 작업이다.
"""

from typing import Literal, Self
from uuid import UUID

from pydantic import Field, model_validator

from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.tools.contracts import ToolInput


class FileLookupInput(ToolInput):
    """파일 찾기·원문 읽기·내용 검색. file_id는 기존 attachment ID다."""

    action: Literal["search", "read", "search_content"]
    activity_id: BigintId | None = None
    file_id: UUID | None = None
    query: str | None = None
    page_start: int | None = Field(default=None, ge=1)
    page_end: int | None = Field(default=None, ge=1)
    unit_start: int | None = Field(default=None, ge=1)
    unit_end: int | None = Field(default=None, ge=1)
    cursor: str | None = None
    limit: int = Field(default=20, ge=1, le=50)

    @model_validator(mode="after")
    def require_file_and_range(self) -> Self:
        if self.action != "search" and self.file_id is None:
            raise ValueError("원문 조회에는 file_id가 필요합니다.")
        if self.action == "search_content" and not (self.query and self.query.strip()):
            raise ValueError("내용 검색에는 검색어가 필요합니다.")
        page = self.page_start is not None or self.page_end is not None
        unit = self.unit_start is not None or self.unit_end is not None
        if page and unit:
            raise ValueError("페이지와 구간을 함께 지정할 수 없습니다.")
        for start, end in ((self.page_start, self.page_end), (self.unit_start, self.unit_end)):
            if end is not None and (start is None or end < start):
                raise ValueError("끝 위치는 시작 위치 이상이어야 합니다.")
        return self
