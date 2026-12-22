"""프로그램 설명: 새 변경안과 기존 저장 전 변경안 합치기

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 같은 블록 수정은 최신 작업으로 교체, 같은 추가는 근거만 합침 [FO-252] |
| 2026.12.21 | 최진혁 | 같은 추가 합치기는 앞선 변경안과만, 내용 없는 템플릿 칸은 제외 [FO-252] |
| 2026.12.22 | 최진혁 | 기존 문장 보존 검사의 숫자 경계를 정규화 전 원문으로 판정 [FO-254] |

## 역할

명세의 reconcile_experience_plan 중 코드로 정하는 부분이다.

- 같은 블록을 다시 수정하면 앞선 수정 작업을 새 작업으로 바꾼다. 계획 모델에는 앞선 변경안을
  보여 주므로 새 작업이 앞선 내용까지 담은 최종 내용이다.
- 같은 부모·칸·내용의 추가가 앞선 변경안에 있으면 새로 만들지 않고 근거(출처·후보)만 합친다.
  내용 없는 템플릿 칸(앵커 등)은 다른 에피소드일 수 있어 합치지 않는다.
  새 작업이 그 추가를 부모로 가리키면 기존 작업 ID로 바꾼다.
- 한 번의 계획 안에서 같은 블록을 두 번 수정하면 계획 오류다.
"""

from collections.abc import Sequence

from pydantic import JsonValue

from features.experience_agent.tools.experience_organize.contracts import ExperiencePlan
from features.experience_agent.tools.experience_organize.planning.fact_guard import number_spans

Item = dict[str, JsonValue]


def _norm_positions(text: str) -> tuple[str, list[int]]:
    """비교용 문자열과 각 글자의 원문 위치를 함께 만든다."""
    chars, positions = [], []
    negative_signs = {
        start
        for number, start, _ in number_spans(text)
        if number.startswith("-") and text[start] == "-"
    }
    for index, char in enumerate(text):
        if (
            not (char.isspace() or char in ".,·/()[]-→~")
            or (
                char == "."
                and index > 0
                and index + 1 < len(text)
                and text[index - 1].isdigit()
                and text[index + 1].isdigit()
            )
            or (char == "-" and index in negative_signs)
        ):
            chars.append(char)
            positions.append(index)
    return "".join(chars), positions


def _norm(text: str) -> str:
    """공백과 문장부호는 무시하되 소수점과 숫자 부호는 보존한다."""
    return _norm_positions(text)[0]


def preserves_content(before: str, after: str) -> bool:
    """이전 문장이 유지되는지 비교하고 숫자의 일부만 일치하는 경우는 거절한다."""
    original = _norm(before)
    result, positions = _norm_positions(after)
    original_numbers = [number for number, _, _ in number_spans(before)]
    result_numbers = list(number_spans(after))
    if not original:
        return True
    start = 0
    while (start := result.find(original, start)) >= 0:
        end = start + len(original)
        raw_start, raw_end = positions[start], positions[end - 1] + 1
        # 숫자 경계는 정규화 전 원문으로 본다. "5 / 2026"의 5는 그대로 남은 것이고,
        # "15"·"5.5"·"-5"의 일부인 5는 남은 것이 아니다.
        left_ok = not (
            original[0].isdigit()
            and raw_start > 0
            and (
                after[raw_start - 1].isdigit()
                or after[raw_start - 1] in "+-"
                or (
                    after[raw_start - 1] == "." and raw_start > 1 and after[raw_start - 2].isdigit()
                )
            )
        )
        right_ok = not (
            original[-1].isdigit()
            and raw_end < len(after)
            and (
                after[raw_end].isdigit()
                or (
                    after[raw_end] == "."
                    and raw_end + 1 < len(after)
                    and after[raw_end + 1].isdigit()
                )
            )
        )
        matched_numbers = [
            number
            for number, number_start, number_end in result_numbers
            if number_start < raw_end and number_end > raw_start
        ]
        if left_ok and right_ok and matched_numbers == original_numbers:
            return True
        start += 1
    return False


def latest_update(draft: Sequence[Item], target_id: str) -> Item | None:
    """같은 대상의 가장 최근 저장 전 수정 작업."""
    return next(
        (
            item
            for item in reversed(draft)
            if item.get("action") == "update" and item.get("target_id") == target_id
        ),
        None,
    )


def plan_additions(plan: ExperiencePlan) -> tuple[Item, ...]:
    """계획의 변경 작업을 저장 전 변경안 항목(근거 포함)으로 바꾼다."""
    return tuple(
        {
            **item.change.model_dump(mode="json"),
            "source_refs": list(item.source_refs),
            "candidate_ids": list(item.candidate_ids),
        }
        for item in plan.items
    )


class ReconcileError(ValueError):
    """같은 계획 안에서 같은 블록을 두 번 수정하는 등 합칠 수 없는 변경안."""


def _add_key(item: Item) -> tuple | None:
    # 내용 없는 템플릿 칸(앵커 등)은 서로 다른 에피소드일 수 있어 합치지 않는다.
    if item.get("action") != "add" or (
        item.get("content") is None and item.get("section_kind") is None
    ):
        return None
    return (
        item.get("parent_id"),
        item.get("parent_item_id"),
        item.get("section_kind"),
        item.get("slot_id"),
        item.get("content"),
    )


def _merge_refs(left: JsonValue, right: JsonValue) -> list[JsonValue]:
    merged = list(left) if isinstance(left, list) else []
    for value in right if isinstance(right, list) else []:
        if value not in merged:
            merged.append(value)
    return merged


def staged_items(draft: Sequence[Item], new: Sequence[Item]) -> tuple[Item, ...]:
    """기존 변경안에 새 작업을 합친 최종 저장 전 변경안."""
    targets = [item.get("target_id") for item in new if item.get("action") == "update"]
    if len(targets) != len(set(targets)):
        raise ReconcileError("같은 블록을 한 계획에서 두 번 수정할 수 없습니다.")
    result: list[Item] = [dict(item) for item in draft]
    renamed: dict[str, str] = {}
    for raw in new:
        item = dict(raw)
        parent = item.get("parent_item_id")
        if isinstance(parent, str) and parent in renamed:
            item["parent_item_id"] = renamed[parent]
        if item.get("action") == "update":
            result = [
                old
                for old in result
                if not (old.get("action") == "update" and old.get("target_id") == item["target_id"])
            ]
            result.append(item)
            continue
        key = _add_key(item)
        # 같은 추가는 앞선 변경안과만 합친다. 이번 계획 안의 작업끼리는 모델·코드가 이미 정리했다.
        same = next((old for old in result[: len(draft)] if key and _add_key(old) == key), None)
        if same is None:
            result.append(item)
            continue
        renamed[str(item["item_id"])] = str(same["item_id"])
        for field in ("source_refs", "candidate_ids"):
            same[field] = _merge_refs(same.get(field), item.get(field))
    ids = [item.get("item_id") for item in result]
    if len(ids) != len(set(ids)):
        raise ReconcileError("변경 작업 ID가 기존 변경안과 겹칩니다.")
    return tuple(result)
