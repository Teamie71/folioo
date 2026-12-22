"""프로그램 설명: 경험 정리 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 저장된 사용자 카테고리 대상 입력 추가 [FO-253] |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 등록용 입력 계약 정의 [FO-247] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/experience_organize.py`에서 `tools/experience_organize/tool.py`로 이동 [FO-252] |
| 2026.12.21 | 최진혁 | 핸들러 위치와 등록 시점 안내 [FO-252] |
| 2026.12.21 | 최진혁 | 핸들러를 handler.py로 옮기고 기본 도구 등록 반영 [FO-252] |
| 2026.12.21 | 최진혁 | source_refs의 파일 ID(파일 전체 정리) 판별 함수 [FO-252] |
| 2026.12.22 | 최진혁 | 저장 전 사용자 카테고리 대상 입력 [FO-254] |

## 역할

사용자 원문과 선택한 파일 내용, 현재 활동과 템플릿을 바탕으로 변경안을 만든다.
plan_experience_changes()의 상세 계약을 구현 전에 다시 검증하며 원문에 없는 사실을 만들지 않는다.

## 구현 상태

도구 설명·입력 스키마를 정의한다. 핸들러는 handler.build_experience_organize이며 기본 도구에 등록한다.
일반 원문은 후보를 추출해 둘 이상이면 선택을 기다리고 하나면 바로 정리한다.
"""

from uuid import UUID

from pydantic import Field, field_validator

from features.experience_agent.integrations.contracts import BigintId
from features.experience_agent.tools.contracts import ToolInput


class ExperienceOrganizeInput(ToolInput):
    """확보한 원문 참조를 현재 활동의 저장 전 변경안으로 정리한다."""

    instruction: str = Field(min_length=1)
    source_refs: tuple[str, ...] = Field(min_length=1)
    target_category_item_id: str | None = Field(
        default=None,
        description=(
            "사용자가 새 사용자 카테고리를 명시적으로 요청해 생성한 경우에만 그 작업 ID를 넣습니다. "
            "일반 정리는 비워 둡니다."
        ),
    )
    target_category_id: BigintId | None = Field(
        default=None,
        description=(
            "사용자가 특정 기존 사용자 카테고리를 명시적으로 지정한 경우에만 그 블록 ID를 넣습니다. "
            "기본 카테고리에 정리할 때는 비워 둡니다."
        ),
    )

    @field_validator("target_category_item_id")
    @classmethod
    def nonblank_target(cls, value: str | None) -> str | None:
        if value is not None and (not value.strip() or value != value.strip()):
            raise ValueError("카테고리 작업 ID를 확인해 주세요.")
        return value

    @field_validator("instruction")
    @classmethod
    def nonblank_instruction(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("정리 요청이 필요합니다.")
        return value

    @field_validator("source_refs")
    @classmethod
    def unique_sources(cls, value: tuple[str, ...]) -> tuple[str, ...]:
        if any(not item.strip() for item in value) or len(set(value)) != len(value):
            raise ValueError("원문 참조는 비어 있지 않고 유일해야 합니다.")
        return value


def file_id_ref(ref: str) -> str | None:
    """파일 ID(UUID) 형식의 원문 참조면 정규화한 값을 돌려준다. 파일 전체 정리에 쓴다."""
    try:
        return str(UUID(ref))
    except ValueError:
        return None
