"""프로그램 설명: 경험 정리 도구의 입력 형식

정리할 원문(source_refs)과 요청 내용을 받고, 사용자가 카테고리를 지정했을 때만 그 대상을 받는다.
실제 진행은 handler가 한다.

작성자: 최진혁
최초 작성일: 2026.12.15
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
