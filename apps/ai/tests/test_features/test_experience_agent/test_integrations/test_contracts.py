"""프로그램 설명: 기존 커밋 계약·메모리 작업 DTO 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | 계약 테스트 이관·새 작업·배치·버전 검증 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

경험정리 내부 스키마 테스트
"""

from typing import Any

import pytest
from pydantic import ValidationError

from features.experience_agent.integrations.contracts import (
    AppliedItem,
    CommitAddItem,
    CommitDeleteItem,
    CommitItem,
    CommitMoveItem,
    CommitPlacement,
    CommitRequest,
    CommitResult,
    CommitUpdateItem,
    ExplicitRequest,
    StructuredItem,
)

# ===== structured output =====


# ===== StructuredItem 부모 참조 =====


def test_structured_item_rejects_both_parent_refs():
    """parent_ref와 parent_item_id를 동시에 지정할 수 없다."""
    with pytest.raises(ValidationError, match="동시에 지정할 수 없습니다"):
        StructuredItem(
            item_id="it_1",
            action="add",
            parent_ref="b_20",
            parent_item_id="it_0",
        )


def test_structured_item_add_requires_a_parent():
    """add는 부모 참조가 하나 필요하다."""
    with pytest.raises(ValidationError, match="parent_ref 또는 parent_item_id"):
        StructuredItem(item_id="it_1", action="add")


@pytest.mark.parametrize(
    "kwargs",
    [
        {"parent_ref": "b_20"},
        {"parent_item_id": "it_0"},
    ],
)
def test_structured_item_add_accepts_either_parent(kwargs):
    """기존 블록은 parent_ref, 같은 요청의 신규 블록은 parent_item_id를 쓴다."""
    item = StructuredItem(item_id="it_1", action="add", text="내용", **kwargs)

    assert item.action == "add"


def test_structured_item_update_requires_target():
    with pytest.raises(ValidationError, match="target_ref가 필요합니다"):
        StructuredItem(item_id="it_1", action="update", text="내용")


def test_structured_item_update_cannot_change_parent():
    """update는 배정을 바꿀 수 없다."""
    with pytest.raises(ValidationError, match="부모를 바꿀 수 없습니다"):
        StructuredItem(
            item_id="it_1",
            action="update",
            target_ref="b_55",
            parent_ref="b_20",
        )


def test_structured_item_has_no_level_or_position():
    """level·position은 메인 서버가 계산하므로 LLM 출력에 없다."""
    fields = set(StructuredItem.model_fields)

    assert "level" not in fields
    assert "position" not in fields


# ===== 커밋 operation =====


def test_commit_add_requires_exactly_one_parent():
    with pytest.raises(ValidationError, match="정확히 하나"):
        CommitAddItem(item_id="it_1", parent_id="3021", parent_item_id="it_0")

    with pytest.raises(ValidationError, match="정확히 하나"):
        CommitAddItem(item_id="it_1")


def test_commit_add_allows_empty_content_for_template_slot():
    """템플릿 빈 슬롯과 카테고리 컨테이너는 content 없이 보낸다."""
    item = CommitAddItem(
        item_id="it_1",
        parent_id="3021",
        slot_id="PROBLEM_SOLVING.TROUBLESHOOTING.CAUSE",
    )

    assert item.content is None


def test_commit_content_length_limit():
    """content는 공백 제외 1~500자다."""
    CommitAddItem(item_id="it_1", parent_id="3021", content="가" * 500)

    with pytest.raises(ValidationError, match="500자"):
        CommitAddItem(item_id="it_1", parent_id="3021", content="가" * 501)


def test_commit_content_rejects_whitespace_only():
    with pytest.raises(ValidationError, match="공백만"):
        CommitUpdateItem(item_id="it_2", target_id="3055", content="   ")


def test_commit_content_length_ignores_surrounding_whitespace():
    """공백을 제외하고 센다."""
    item = CommitAddItem(item_id="it_1", parent_id="3021", content="  " + "가" * 500 + "  ")

    assert item.content is not None


# ===== API 명세 4-2 예시와 대조 =====


def test_commit_items_match_spec_example():
    """API 명세 4-2의 예시 JSON이 그대로 직렬화된다."""
    add = CommitAddItem(
        item_id="it_1",
        parent_id="3021",
        parent_item_id=None,
        section_kind=None,
        slot_id="PROBLEM_SOLVING.SUMMARY",
        content="결제 모듈 타임아웃으로 주문 실패율이 12%까지 올랐다.",
        after_id=None,
    )
    update = CommitUpdateItem(
        item_id="it_2",
        target_id="3055",
        content="원인은 외부 PG사 응답 지연이었고 로그 분석으로 확인했다.",
    )

    assert add.model_dump() == {
        "item_id": "it_1",
        "action": "add",
        "parent_id": "3021",
        "parent_item_id": None,
        "section_kind": None,
        "slot_id": "PROBLEM_SOLVING.SUMMARY",
        "content": "결제 모듈 타임아웃으로 주문 실패율이 12%까지 올랐다.",
        "after_id": None,
    }
    assert update.model_dump() == {
        "item_id": "it_2",
        "action": "update",
        "target_id": "3055",
        "content": "원인은 외부 PG사 응답 지연이었고 로그 분석으로 확인했다.",
    }


def test_commit_delete_item_matches_spec_example():
    """메인 서버 변경사항(2026-09-20)의 delete operation 형태."""
    delete = CommitDeleteItem(item_id="it_3", target_id="3021")

    assert delete.model_dump() == {
        "item_id": "it_3",
        "action": "delete",
        "target_id": "3021",
    }


def test_applied_item_carries_optional_action():
    """applied 항목의 action(2026-09-20 추가)은 메인 응답을 그대로 반영한다.

    이전 메인 서버 버전은 이 필드를 안 보낼 수 있어 optional이어야 한다.
    """
    without_action = AppliedItem(
        item_id="it_1", block_id="3701", path="교내 커머스 리뉴얼 > 문제해결"
    )
    assert without_action.action is None

    with_action = AppliedItem(
        item_id="it_3", block_id="3021", path="교내 커머스 리뉴얼 > 문제해결", action="delete"
    )
    assert with_action.action == "delete"


def test_commit_result_carries_dropped_items():
    """dropped는 AI 서버가 채운다. 커밋 API 응답에는 없다."""
    result = CommitResult(
        request_id="550e8400-e29b-41d4-a716-446655440000",
        previous_version=42,
        map_version=43,
        revert_to_version=42,
        can_revert=True,
        applied=[{"item_id": "it_1", "block_id": "3701", "path": "교내 커머스 리뉴얼 > 문제해결"}],
        dropped=[{"item_id": "it_9", "reason": "validation_retry_exceeded"}],
    )

    assert result.dropped[0].reason == "validation_retry_exceeded"
    assert result.applied[0].path == "교내 커머스 리뉴얼 > 문제해결"


# ===== 새 메인 서버 DTO와 요청 조건 =====


def new_request(items: list[CommitItem | dict[str, Any]], **kwargs: Any) -> CommitRequest:
    """현재 활동·버전이 포함된 새 계약의 테스트 요청을 만든다."""
    return CommitRequest(
        user_id="123",
        request_id="550e8400-e29b-41d4-a716-446655440000",
        base_map_version=42,
        activity_id="200",
        base_activity_version=7,
        items=items,
        **kwargs,
    )


@pytest.mark.parametrize(
    "message_id", ["01", "0", "-1", "9223372036854775808", "message-uuid", 1024]
)
def test_explicit_request_requires_backend_bigint_string(message_id: str | int) -> None:
    """원문 메시지 ID는 범위 안의 양의 정수 문자열이어야 한다."""
    with pytest.raises(ValidationError):
        ExplicitRequest(message_id=message_id, quote="옮겨줘")


def test_explicit_request_preserves_original_quote_and_rejects_blank() -> None:
    """인용문의 원문 공백은 보존하되 공백만 있는 근거는 거절한다."""
    assert ExplicitRequest(message_id="1024", quote="  옮겨줘  ").quote == "  옮겨줘  "
    with pytest.raises(ValidationError):
        ExplicitRequest(message_id="1024", quote="   ")


@pytest.mark.parametrize("placement,after_id", [("after", None), ("first", "401"), ("last", "401")])
def test_placement_rejects_inconsistent_reference(
    placement: CommitPlacement, after_id: str | None
) -> None:
    """배치 위치와 기준 형제 ID가 맞지 않는 조합은 거절한다."""
    with pytest.raises(ValidationError):
        CommitAddItem(
            item_id="it_1", parent_id="300", content="내용", placement=placement, after_id=after_id
        )


def test_default_placement_keeps_append_and_legacy_after_id_semantics() -> None:
    """위치 생략과 기존 after_id 전달 방식을 유지한다."""
    append = CommitAddItem(item_id="it_1", parent_id="300", content="내용")
    legacy_after = CommitAddItem(item_id="it_2", parent_id="300", content="내용", after_id="401")
    assert append.placement is None and append.after_id is None
    assert legacy_after.placement is None and legacy_after.after_id == "401"


def test_category_name_uses_content_and_rejects_unrecognized_field() -> None:
    """사용자 카테고리명은 content로 보내고 별도 이름 필드는 거절한다."""
    category = CommitAddItem(
        item_id="category", parent_id="200", content="협업 경험", placement="last"
    )
    assert new_request([category]).items[0].content == "협업 경험"
    with pytest.raises(ValidationError):
        CommitAddItem(item_id="category", parent_id="200", category_name="협업 경험")


@pytest.mark.parametrize(
    "items",
    [
        [],
        [
            {"item_id": "same", "action": "add", "parent_id": "300"},
            {"item_id": "same", "action": "add", "parent_id": "300"},
        ],
        [
            {"item_id": "child", "action": "add", "parent_item_id": "later"},
            {"item_id": "later", "action": "add", "parent_id": "300"},
        ],
        [
            {"item_id": "not_parent", "action": "update", "target_id": "401", "content": "내용"},
            {"item_id": "child", "action": "add", "parent_item_id": "not_parent"},
        ],
    ],
)
def test_request_rejects_empty_duplicate_or_invalid_dependency(
    items: list[dict[str, Any]],
) -> None:
    """빈 작업·중복 ID·생성 순서에 맞지 않는 부모 참조는 거절한다."""
    with pytest.raises(ValidationError):
        new_request(items)


def test_request_accepts_parent_before_child_and_move_to_new_parent() -> None:
    """앞서 생성한 부모 아래에 자식을 만들거나 기존 블록을 옮길 수 있다."""
    request = new_request(
        [
            CommitAddItem(item_id="parent", parent_id="200", content="협업 경험"),
            CommitAddItem(item_id="child", parent_item_id="parent", content="조율 경험"),
            CommitMoveItem(
                item_id="move",
                target_id="401",
                parent_item_id="parent",
                explicit_request=ExplicitRequest(
                    message_id="1024", quote="협업 경험 아래로 옮겨줘"
                ),
            ),
        ]
    )
    assert (
        request.model_dump(mode="json", exclude_none=True)["items"][2]["parent_item_id"] == "parent"
    )


@pytest.mark.parametrize(
    "item",
    [
        {"item_id": "delete", "action": "delete", "target_id": "401"},
        {"item_id": "rename", "action": "update", "target_id": "200", "content": "인턴"},
        {"item_id": "move", "action": "move", "target_id": "401", "parent_id": "300"},
    ],
)
def test_new_sensitive_operations_require_explicit_request(item: dict[str, str]) -> None:
    """삭제·활동명 변경·이동에는 사용자 원문 근거가 필요하다."""
    with pytest.raises(ValidationError):
        new_request([item])


def test_activity_rename_limit_and_raw_content_limit_match_backend() -> None:
    """활동명 20자와 공백 포함 내용 500자 제한을 검사한다."""
    evidence = ExplicitRequest(message_id="1024", quote="활동명을 바꿔줘")
    with pytest.raises(ValidationError, match="20자"):
        new_request(
            [
                CommitUpdateItem(
                    item_id="rename", target_id="200", content="가" * 21, explicit_request=evidence
                )
            ]
        )
    with pytest.raises(ValidationError, match="공백 포함"):
        new_request([CommitAddItem(item_id="content", parent_id="300", content=" " + "가" * 500)])


def test_new_result_preserves_move_and_activity_versions_without_changing_map_meaning() -> None:
    """이동 결과와 활동 버전을 전체 맵 버전과 구분해 보존한다."""
    result = CommitResult(
        request_id="550e8400-e29b-41d4-a716-446655440000",
        previous_version=42,
        map_version=43,
        activity_id="200",
        previous_activity_version=7,
        activity_version=8,
        revert_to_version=42,
        can_revert=False,
        applied=[
            {
                "item_id": "move",
                "action": "move",
                "block_id": "401",
                "path": "프로젝트 > 활동 > 담당업무",
            }
        ],
    )
    raw = result.model_dump()
    assert raw["previous_version"] == 42 and raw["previous_activity_version"] == 7
    assert raw["revert_to_version"] == 42 and raw["activity_version"] == 8


def test_name_and_content_emoji_limits_follow_backend_utf16_length() -> None:
    """이모지 길이도 백엔드와 같은 UTF-16 단위로 검사한다."""
    evidence = ExplicitRequest(message_id="1024", quote="이름 바꿔줘")
    with pytest.raises(ValidationError, match="20자"):
        new_request(
            [
                CommitUpdateItem(
                    item_id="rename", target_id="200", content="😀" * 11, explicit_request=evidence
                )
            ]
        )
    with pytest.raises(ValidationError, match="공백 포함"):
        new_request([CommitAddItem(item_id="content", parent_id="300", content="😀" * 251)])
