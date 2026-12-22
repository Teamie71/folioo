"""프로그램 설명: 블록 편집 도구의 입력 형식

대상이 정해진 수정·삭제·이동·활동명 변경·카테고리 생성과, 저장 전 변경안 보정(revise_draft)을 받는다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 문장 일부만 바꾸는 old_text 입력과 삭제한 문장을 되살리는 restore 추가 [FO-256] |
"""

from typing import Literal, Self

from pydantic import Field, JsonValue, model_validator

from features.experience_agent.integrations.contracts import (
    BigintId,
    CommitPlacement,
    ExplicitRequest,
    SectionKind,
)
from features.experience_agent.tools.contracts import ToolInput


class BlockEditInput(ToolInput):
    """현재 활동의 편집·변경안 보정 입력. 실제 맵 쓰기는 수행하지 않는다."""

    action: Literal[
        "update", "delete", "move", "rename_activity", "create_category", "restore", "revise_draft"
    ]
    target_id: BigintId | None = None
    content: str | None = None
    old_text: str | None = Field(
        default=None,
        min_length=1,
        description=(
            "update에서 문장 일부만 바꿀 때, 지금 문장에 있는 바꿀 부분을 글자 그대로 넣습니다. "
            "이때 content에는 그 자리에 들어갈 말만 넣고, 나머지 문장은 서버가 그대로 둡니다."
        ),
    )
    section_kind: SectionKind | None = None
    parent_id: BigintId | None = None
    placement: CommitPlacement = "last"
    after_id: BigintId | None = None
    explicit_request: ExplicitRequest | None = None
    expected_draft_version: int | None = Field(default=None, ge=0)
    replace_item_ids: tuple[str, ...] = ()
    replacement_items: tuple[dict[str, JsonValue], ...] = ()
    remove_item_ids: tuple[str, ...] = ()
    reason: str | None = None

    @model_validator(mode="after")
    def require_operation_fields(self) -> Self:
        if self.content is not None:
            limit = 20 if self.action == "rename_activity" else 500
            if len(self.content.encode("utf-16-le")) // 2 > limit:
                raise ValueError(f"새 내용은 {limit}자 이내여야 합니다.")
        if (
            self.action in ("update", "delete", "move", "rename_activity", "restore")
            and self.target_id is None
        ):
            raise ValueError(
                "대상 블록 ID가 필요합니다. 사용자에게 묻지 말고 experience_lookup search로 찾으세요."
            )
        if self.action in ("update", "rename_activity") and not (
            self.content and self.content.strip()
        ):
            raise ValueError("새 내용이 필요합니다.")
        if self.old_text is not None and self.action != "update":
            raise ValueError("old_text는 update에만 사용합니다.")
        if self.action == "create_category":
            if self.section_kind is None and not (self.content and self.content.strip()):
                raise ValueError("사용자 카테고리 이름이 필요합니다.")
            if self.section_kind is not None and self.content is not None:
                raise ValueError("기본 카테고리는 section_kind만 사용합니다.")
        elif self.section_kind is not None:
            raise ValueError("section_kind는 카테고리 생성에만 사용할 수 있습니다.")
        if (
            self.action in ("delete", "move", "rename_activity", "create_category", "restore")
            and self.explicit_request is None
        ):
            raise ValueError("명시적 사용자 요청 근거가 필요합니다.")
        if self.action in ("move", "create_category") and self.parent_id is None:
            raise ValueError("부모 블록 ID가 필요합니다.")
        if self.placement == "after" and self.after_id is None:
            raise ValueError("특정 블록 뒤에 놓으려면 after_id가 필요합니다.")
        if self.placement != "after" and self.after_id is not None:
            raise ValueError("after_id는 placement=after에서만 사용합니다.")
        if self.action == "revise_draft":
            if self.expected_draft_version is None or not (self.reason and self.reason.strip()):
                raise ValueError("예상 변경안 버전과 보정 이유가 필요합니다.")
            ids = (*self.replace_item_ids, *self.remove_item_ids)
            if not ids or len(set(ids)) != len(ids) or any(not item.strip() for item in ids):
                raise ValueError("교체·제외할 작업 ID가 필요하며 중복할 수 없습니다.")
            if len(self.replace_item_ids) != len(self.replacement_items):
                raise ValueError("교체 대상과 새 작업을 같은 개수·순서로 전달해야 합니다.")
        return self
