"""프로그램 설명: 블록 편집 도구

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 도구 등록용 입력 계약 정의 [FO-247] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `tools/block_edit.py`에서 `tools/block_edit/tool.py`로 이동 [FO-252] |
| 2026.12.22 | 최진혁 | 기본·사용자 카테고리 생성 입력 계약 [FO-254] |
| 2026.12.22 | 최진혁 | 변경안 보정(revise_draft) 연결, 교체 대상과 새 작업 개수 일치 검사 [FO-254] |

## 역할

대상이 정해진 수정·삭제·이동·활동명 변경·사용자 카테고리 생성 작업을 준비한다.
action='revise_draft'로 저장 전 변경안의 작업을 제외·교체하고 최종 변경안 전체를 검증한다.

## 구현 상태

여섯 편집 동작(변경안 보정 포함)을 연결한다.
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
        "update", "delete", "move", "rename_activity", "create_category", "revise_draft"
    ]
    target_id: BigintId | None = None
    content: str | None = None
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
            self.action in ("update", "delete", "move", "rename_activity")
            and self.target_id is None
        ):
            raise ValueError("대상 블록 ID가 필요합니다.")
        if self.action in ("update", "rename_activity") and not (
            self.content and self.content.strip()
        ):
            raise ValueError("새 내용이 필요합니다.")
        if self.action == "create_category":
            if self.section_kind is None and not (self.content and self.content.strip()):
                raise ValueError("사용자 카테고리 이름이 필요합니다.")
            if self.section_kind is not None and self.content is not None:
                raise ValueError("기본 카테고리는 section_kind만 사용합니다.")
        elif self.section_kind is not None:
            raise ValueError("section_kind는 카테고리 생성에만 사용할 수 있습니다.")
        if (
            self.action in ("delete", "move", "rename_activity", "create_category")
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
