"""프로그램 설명: 백엔드 요청·응답 및 기존 결과 호환 형식

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.19 | 최진혁 | 숫자 ID 형식 패턴을 입력 오류 안내에서 쓰도록 분리 [FO-250] |
| 2026.12.16 | 최진혁 | 계약 이관·활동 버전·이동·요청 근거·오류 형식 반영 [FO-246] |
| 2026.12.15 | 최진혁 | 인증·설정 참조 전환 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

메인 서버의 활동 버전 기반 저장 계약과 과거 저장 결과를 함께 지원한다.
StructuredItem·GapType·NodeName은 기존 테스트·과거 API 기록 호환에만 사용한다.

이관 출처: experience_map/schemas.py. 원본 코드의 작성자·최초 작성일은 미확인이다.
활동 ID·활동 버전·이동·배치·explicit_request·구조화 오류의 전송 형식을 정의한다.
메시지 실존·원문 대조와 맵 범위·정책 검증, 신규 실행 계층 연결은 별도로 수행한다.
"""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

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


# ===== 백엔드 저장 계약 =====


def _bigint_id(value: str) -> str:
    if int(value) > 2**63 - 1:
        raise ValueError("ID는 PostgreSQL BIGINT 범위여야 합니다.")
    return value


BIGINT_ID_PATTERN = r"^[1-9][0-9]{0,18}$"
BigintId = Annotated[
    str,
    StringConstraints(strict=True, pattern=BIGINT_ID_PATTERN),
    AfterValidator(_bigint_id),
]
CommitPlacement = Literal["first", "last", "after"]
CommitRecovery = Literal["repair", "refresh", "ask_user", "stop"]


def _backend_text_length(value: str) -> int:
    """메인 서버 JavaScript String.length와 같은 UTF-16 단위로 센다."""
    return len(value.encode("utf-16-le")) // 2


class ExplicitRequest(BaseModel):
    """사용자 원문 근거. 메시지 실존·요청 소속·인용 일치는 실행 계층이 검사한다."""

    model_config = ConfigDict(extra="forbid")

    message_id: BigintId
    quote: str = Field(min_length=1)

    @field_validator("quote")
    @classmethod
    def _nonblank_quote(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("quote는 공백일 수 없습니다.")
        return value


def _check_parent(parent_id: str | None, parent_item_id: str | None) -> None:
    if (parent_id is None) == (parent_item_id is None):
        raise ValueError("parent_id와 parent_item_id 중 정확히 하나가 필요합니다.")


def _check_placement(placement: CommitPlacement | None, after_id: str | None) -> None:
    if placement == "after" and after_id is None:
        raise ValueError("placement=after이면 after_id가 필요합니다.")
    if placement in ("first", "last") and after_id is not None:
        raise ValueError("after_id는 placement=after 또는 placement 생략 시에만 허용합니다.")


class CommitAddItem(BaseModel):
    """기본 카테고리·사용자 카테고리·내용 생성. 사용자 카테고리 이름도 content로 전달한다."""

    model_config = ConfigDict(extra="forbid")

    item_id: str = Field(min_length=1)
    action: Literal["add"] = "add"
    parent_id: BigintId | None = None
    parent_item_id: str | None = Field(None, min_length=1)
    section_kind: SectionKind | None = None
    slot_id: str | None = None
    content: str | None = None
    after_id: BigintId | None = None
    placement: CommitPlacement | None = Field(None, exclude_if=lambda v: v is None)
    explicit_request: ExplicitRequest | None = Field(None, exclude_if=lambda v: v is None)

    @model_validator(mode="after")
    def _check(self) -> "CommitAddItem":
        _check_parent(self.parent_id, self.parent_item_id)
        _check_placement(self.placement, self.after_id)
        _validate_content(self.content)
        return self


class CommitUpdateItem(BaseModel):
    """활동명·사용자 카테고리명·내용 수정. 대상별 권한·보호 속성은 맵 검증에서 확인한다."""

    model_config = ConfigDict(extra="forbid")

    item_id: str = Field(min_length=1)
    action: Literal["update"] = "update"
    target_id: BigintId
    content: str | None = None
    explicit_request: ExplicitRequest | None = Field(None, exclude_if=lambda v: v is None)

    @model_validator(mode="after")
    def _check(self) -> "CommitUpdateItem":
        _validate_content(self.content)
        return self


class CommitDeleteItem(BaseModel):
    """사용자 카테고리·하위 내용 삭제. 새 활동 버전 요청에는 원문 근거가 필요하다."""

    model_config = ConfigDict(extra="forbid")

    item_id: str = Field(min_length=1)
    action: Literal["delete"] = "delete"
    target_id: BigintId
    explicit_request: ExplicitRequest | None = Field(None, exclude_if=lambda v: v is None)


class CommitMoveItem(BaseModel):
    """같은 활동 안의 CONTENT 이동. 하위 트리·깊이·보호 속성은 맵 검증에서 확인한다."""

    model_config = ConfigDict(extra="forbid")

    item_id: str = Field(min_length=1)
    action: Literal["move"] = "move"
    target_id: BigintId
    parent_id: BigintId | None = None
    parent_item_id: str | None = Field(None, min_length=1)
    placement: CommitPlacement | None = None
    after_id: BigintId | None = None
    explicit_request: ExplicitRequest

    @model_validator(mode="after")
    def _check(self) -> "CommitMoveItem":
        _check_parent(self.parent_id, self.parent_item_id)
        _check_placement(self.placement, self.after_id)
        if self.target_id in (self.parent_id, self.after_id):
            raise ValueError("자기 하위 또는 자기 바로 뒤로 이동할 수 없습니다.")
        return self


CommitItem = Annotated[
    CommitAddItem | CommitUpdateItem | CommitDeleteItem | CommitMoveItem,
    Field(discriminator="action"),
]


class CommitRequest(BaseModel):
    """새 저장은 두 활동 필드를 함께 전송한다. 두 필드 생략은 기존 호출 호환용이다."""

    model_config = ConfigDict(extra="forbid")

    user_id: BigintId
    request_id: UUID
    base_map_version: int = Field(strict=True, ge=1)
    activity_id: BigintId | None = None
    base_activity_version: int | None = Field(None, strict=True, ge=1)
    items: list[CommitItem] = Field(min_length=1)

    @model_validator(mode="after")
    def _check(self) -> "CommitRequest":
        if (self.activity_id is None) != (self.base_activity_version is None):
            raise ValueError("activity_id와 base_activity_version은 함께 전달해야 합니다.")
        seen: set[str] = set()
        parents: set[str] = set()
        for item in self.items:
            if item.item_id in seen:
                raise ValueError("item_id는 요청 안에서 유일해야 합니다.")
            parent_item_id = getattr(item, "parent_item_id", None)
            if parent_item_id is not None and parent_item_id not in parents:
                raise ValueError("parent_item_id는 앞선 add 작업을 가리켜야 합니다.")
            if self.activity_id is not None:
                content = getattr(item, "content", None)
                if content is not None and _backend_text_length(content) > MAX_CONTENT_LENGTH:
                    raise ValueError("백엔드에 전송하는 content는 공백 포함 500자 이내여야 합니다.")
                if isinstance(item, CommitDeleteItem) and item.explicit_request is None:
                    raise ValueError("새 형식의 delete에는 explicit_request가 필요합니다.")
                if isinstance(item, CommitUpdateItem) and item.target_id == self.activity_id:
                    if item.explicit_request is None:
                        raise ValueError("활동명 변경에는 explicit_request가 필요합니다.")
                    if item.content is None or _backend_text_length(item.content) > 20:
                        raise ValueError("활동명은 비어 있지 않고 20자 이내여야 합니다.")
            seen.add(item.item_id)
            if isinstance(item, CommitAddItem):
                parents.add(item.item_id)
            if self.activity_id is None and (
                isinstance(item, CommitMoveItem)
                or getattr(item, "placement", None) is not None
                or getattr(item, "explicit_request", None) is not None
            ):
                raise ValueError(
                    "새 작업 필드는 activity_id·base_activity_version과 함께 사용해야 합니다."
                )
        return self


class CommitFailureDetails(BaseModel):
    """error.details. 추가 조건도 유실하지 않고 보관하며 recovery 판단은 실행 계층이 한다."""

    model_config = ConfigDict(extra="allow", populate_by_name=True)

    item_id: str | None
    code: str = Field(min_length=1)
    reason: str
    required_condition: str
    recovery: CommitRecovery
    activity_id: str | None = None
    current_map_version: int | None = Field(
        None, validation_alias=AliasChoices("currentMapVersion", "current_map_version")
    )
    current_activity_version: int | None = Field(
        None, validation_alias=AliasChoices("currentActivityVersion", "current_activity_version")
    )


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
    action: Literal["add", "update", "delete", "move"] | None = Field(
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
    # 과거 저장 결과에는 없으므로 None으로 읽고, 응답에서는 없는 값을 새로 만들지 않는다.
    activity_id: BigintId | None = Field(None, exclude_if=lambda v: v is None)
    previous_activity_version: int | None = Field(None, ge=1, exclude_if=lambda v: v is None)
    activity_version: int | None = Field(None, ge=1, exclude_if=lambda v: v is None)
    revert_to_version: int
    can_revert: bool
    applied: list[AppliedItem] = Field(default_factory=list)
    dropped: list[DroppedItem] = Field(default_factory=list)
