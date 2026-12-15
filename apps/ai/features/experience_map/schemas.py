"""프로그램 설명: 기존 커밋 API·저장 결과 호환 스키마

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

기존 HTTP 클라이언트와 저장된 결과 해석에 필요한 DTO만 유지한다. 신규 에이전트 입력 스키마는 별도로 설계한다.
"""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from features.experience_agent.config import MAX_CONTENT_LENGTH, MIN_CONTENT_LENGTH

# ===== 공통 타입 =====

SectionKind = Literal["DETAIL", "ACHIEVEMENT", "TASK", "PROBLEM_SOLVING", "LEARNING"]
"""level 3 카테고리 종류. API 전용 식별자이며 메인이 DB enum으로 매핑한다."""

SECTION_LABELS: dict[str, str] = {
    "DETAIL": "상세정보",
    "ACHIEVEMENT": "주요성과",
    "TASK": "담당업무",
    "PROBLEM_SOLVING": "문제해결",
    "LEARNING": "배운 점",
}

GapType = Literal["extend_block", "new_child_block"]
ItemAction = Literal["add", "update"]
# 삭제된 엔진의 이름은 과거 API 응답·오류 기록 역직렬화용으로만 유지한다.
NodeName = Literal[
    "router",
    "file_processor",
    "file_cleanup",
    "content_filter",
    "target_activity",
    "gap_resolver",
    "structure",
    "refine",
    "validate",
    "commit",
    "gap_analysis",
    "suggestion_response",
    "fallback",
]


def _validate_content(value: str | None) -> str | None:
    """content 길이 검증. 값이 있으면 공백 제외 1~500자."""
    if value is None:
        return None
    stripped = value.strip()
    if not stripped:
        raise ValueError("content가 공백만으로 이루어질 수 없습니다.")
    if not MIN_CONTENT_LENGTH <= len(stripped) <= MAX_CONTENT_LENGTH:
        raise ValueError(
            f"content는 공백 제외 {MIN_CONTENT_LENGTH}~{MAX_CONTENT_LENGTH}자여야 합니다. "
            f"(현재 {len(stripped)}자)"
        )
    return value


# 테스트용 작업 DTO. 실행 엔진은 포함하지 않는다.


class StructuredItem(BaseModel):
    """메모리 맵 테스트에 사용하는 작업 형식.

    `level`·`position`은 메인 서버가 계산하므로 받지 않는다.
    """

    item_id: str = Field(..., description="요청 안에서 유일한 식별자")
    action: ItemAction = Field(..., description="add 또는 update")
    parent_ref: str | None = Field(None, description="기존 블록 별칭. 커밋의 parent_id로 변환된다")
    parent_item_id: str | None = Field(
        None, description="같은 요청에서 앞서 정의한 add item의 item_id"
    )
    target_ref: str | None = Field(None, description="update 대상 블록 별칭")
    section_kind: SectionKind | None = Field(None, description="level 3 카테고리를 생성할 때만")
    slot_id: str | None = Field(None, description="템플릿 슬롯 식별자")
    text: str | None = Field(None, description="블록 내용. 템플릿 빈 슬롯은 None")
    after_ref: str | None = Field(None, description="같은 부모의 형제 블록 별칭")

    @model_validator(mode="after")
    def _check_refs(self) -> "StructuredItem":
        """부모 참조와 action별 필수 필드를 검증한다."""
        if self.parent_ref is not None and self.parent_item_id is not None:
            raise ValueError(
                "parent_ref와 parent_item_id를 동시에 지정할 수 없습니다. "
                "기존 블록이면 parent_ref, 같은 요청의 신규 블록이면 parent_item_id를 씁니다."
            )

        if self.action == "add":
            if self.parent_ref is None and self.parent_item_id is None:
                raise ValueError("add는 parent_ref 또는 parent_item_id가 필요합니다.")
            if self.target_ref is not None:
                raise ValueError("add는 target_ref를 가질 수 없습니다.")
        else:
            if self.target_ref is None:
                raise ValueError("update는 target_ref가 필요합니다.")
            if self.parent_ref is not None or self.parent_item_id is not None:
                raise ValueError("update는 부모를 바꿀 수 없습니다.")
            if self.section_kind is not None:
                raise ValueError("update는 section_kind를 가질 수 없습니다.")
            if self.slot_id is not None or self.after_ref is not None:
                raise ValueError("update는 slot_id·after_ref를 가질 수 없습니다.")

        return self


# ===== 2. 커밋 operation (API 명세 4-2) =====


class CommitAddItem(BaseModel):
    """블록 생성 operation"""

    item_id: str
    action: Literal["add"] = "add"
    parent_id: str | None = Field(None, description="기존 블록의 실제 ID (십진 문자열)")
    parent_item_id: str | None = Field(None, description="같은 요청의 앞선 add item")
    section_kind: SectionKind | None = None
    slot_id: str | None = None
    content: str | None = Field(None, description="카테고리 컨테이너와 템플릿 빈 슬롯은 생략")
    after_id: str | None = Field(None, description="null이면 형제 목록 끝에 추가")

    @model_validator(mode="after")
    def _check(self) -> "CommitAddItem":
        if (self.parent_id is None) == (self.parent_item_id is None):
            raise ValueError("add는 parent_id와 parent_item_id 중 정확히 하나가 필요합니다.")
        _validate_content(self.content)
        return self


class CommitUpdateItem(BaseModel):
    """블록 수정 operation"""

    item_id: str
    action: Literal["update"] = "update"
    target_id: str = Field(..., description="수정 대상 블록의 실제 ID")
    content: str | None = None

    @model_validator(mode="after")
    def _check(self) -> "CommitUpdateItem":
        _validate_content(self.content)
        return self


class CommitDeleteItem(BaseModel):
    """블록 삭제 operation (메인 서버 변경사항 2026-09-20).

    CONTENT 블록(4·5단계)만 지울 수 있다 — 섹션·활동·그룹을 가리키면 메인
    서버가 422(`INVALID_TARGET`)로 거부한다. 하위 블록은 메인 서버가 자동으로
    함께 지우므로 따로 보내면 안 되고, 같은 요청에서 방금 add한 블록은 delete
    대상으로 쓸 수 없다 — 이 제약들은 메인 서버가 검증하며, 현재 이 에이전트는
    스스로 delete를 만들지 않는다(문서 3-10: 블록 삭제 요청은 Fallback 대상).
    이 타입은 커밋 API 계약을 완전히 표현하기 위해 존재한다.
    """

    item_id: str
    action: Literal["delete"] = "delete"
    target_id: str = Field(..., description="삭제 대상 블록의 실제 ID")


CommitItem = CommitAddItem | CommitUpdateItem | CommitDeleteItem


class DroppedItem(BaseModel):
    """커밋 items에서 제외된 항목.

    validate 보정을 초과해 AI 서버가 떨어뜨린 것이므로 메인 서버는 존재를 모른다.
    """

    item_id: str
    reason: str = Field(..., description="예: validation_retry_exceeded")


class AppliedItem(BaseModel):
    """커밋 API가 반영한 블록"""

    item_id: str
    block_id: str
    path: str = Field(..., description="예: 교내 커머스 리뉴얼 > 문제해결")
    action: Literal["add", "update", "delete"] | None = Field(
        None,
        description=(
            "메인 서버 변경사항(2026-09-20)으로 추가된 필드. 프론트 변경 요약에 "
            "쓰이므로 스트림 완료 이벤트로 그대로 전달한다. 이전 메인 서버 버전은 "
            "이 필드를 안 보낼 수 있어 optional이다."
        ),
    )


class CommitResult(BaseModel):
    """커밋 결과. `dropped`만 AI 서버가 채운다."""

    request_id: str
    previous_version: int
    map_version: int
    revert_to_version: int
    can_revert: bool
    applied: list[AppliedItem] = Field(default_factory=list)
    dropped: list[DroppedItem] = Field(default_factory=list)
