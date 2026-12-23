"""프로그램 설명: 저장 기록에서 무엇이 어떻게 바뀌었는지 읽기

저장 기록에는 바뀐 뒤의 위치와 문장만 있어, 바꾸기 전 문장은 같은 블록의 앞선 기록에서 찾는다.
앞선 기록이 없으면 바꾸기 전 내용을 지어내지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 그룹 이름부터 적힌 경로 해석, 수정·추가 구분과 삭제 당시 하위 내용 판단 보완 [FO-256] |
"""

import json
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher

import asyncpg

from features.experience_agent.integrations.map.map_lookup import FIXED_LABELS

KST = timezone(timedelta(hours=9))
# 바꾸기 전 문장과 삭제한 문장을 찾으려고 함께 읽을 앞선 기록 수.
LEDGER_ROWS = 100
CLIP_CHARS = 80
# 새로 정리한 내용이 이보다 많으면 문장 대신 경험 이름만 보여 준다.
ADDED_LINES = 3
SEPARATOR = " > "
SECTION_NAMES = {name for kind, name in FIXED_LABELS.items() if kind.startswith("SECTION_")}
ACTIONS = {"add": "추가", "update": "수정", "move": "이동", "delete": "삭제"}


@dataclass(frozen=True)
class ActivityPlace:
    """지금 활동의 이름과 활동이 속한 그룹의 이름. 이름 없는 그룹이면 group이 없다."""

    name: str | None = None
    group: str | None = None


@dataclass(frozen=True)
class Change:
    """저장 기록 한 건 안의 블록 변경 하나."""

    block_id: str
    action: str
    category: str | None
    text: str
    before: str | None
    # 이 문장이 속한 경험. 카테고리 바로 아래 문장이면 없다.
    experience: str | None = None


def clip(text: str) -> str:
    return text if len(text) <= CLIP_CHARS else text[:CLIP_CHARS] + "…"


def _applied(result: object) -> list[dict]:
    raw = json.loads(result) if isinstance(result, str) else result
    applied = raw.get("applied") if isinstance(raw, dict) else None
    return [
        item
        for item in (applied if isinstance(applied, list) else [])
        if isinstance(item, dict)
        and isinstance(item.get("path"), str)
        and item.get("action") in ACTIONS
        and item.get("block_id") is not None
    ]


def _from_activity(parts: list[str], place: ActivityPlace, names: Collection[str]) -> list[str]:
    """서버는 그룹 이름부터 경로를 적고 이름 없는 그룹은 건너뛴다. 활동 이름부터 시작하도록 맞춘다."""
    first, second = (i < len(parts) and parts[i] in names for i in (0, 1))
    # 활동 이름이 "담당업무"처럼 기본 카테고리와 같을 수 있어 지금 아는 그룹·활동 이름부터 본다.
    if second and (not first or parts[0] == place.group):
        return parts[1:]
    if first and not place.group:
        return parts
    # 이름이 바뀌었으면 활동 바로 아래에 오는 기본 카테고리로 찾는다.
    fixed = [i for i in (0, 1) if i + 1 < len(parts) and parts[i + 1] in SECTION_NAMES]
    if len(fixed) == 1:
        return parts[fixed[0] :]
    if first and not second:
        return parts
    return parts[1:] if place.group and len(parts) > 1 else parts


def _read_saves(rows: Sequence, activity_id: str, place: ActivityPlace) -> list[list[dict]]:
    """저장 기록마다 변경을 꺼내고 경로를 활동 이름부터 시작하도록 맞춘다."""
    saves = [_applied(row["result"]) for row in rows]
    renamed = {
        item["path"].split(SEPARATOR)[-1]
        for save in saves
        for item in save
        if str(item["block_id"]) == activity_id
    }
    names = renamed | ({place.name} if place.name else set())

    def path(item: dict) -> str:
        parts = item["path"].split(SEPARATOR)
        if str(item["block_id"]) == activity_id:
            return parts[-1]
        return SEPARATOR.join(_from_activity(parts, place, names))

    return [[{**item, "path": path(item)} for item in save] for save in saves]


async def read_activity_place(
    pool: asyncpg.Pool | asyncpg.Connection, user_id: str, activity_id: str
) -> ActivityPlace:
    row = await pool.fetchrow(
        """SELECT a.content AS name, g.content AS group_name
             FROM block a LEFT JOIN block g ON g.id=a.parent_id AND g.user_id=a.user_id
            WHERE a.user_id=$1 AND a.id=$2""",
        int(user_id),
        int(activity_id),
    )
    return ActivityPlace(row["name"], row["group_name"]) if row else ActivityPlace()


def read_changes(
    rows: Sequence, activity_id: str, place: ActivityPlace = ActivityPlace()
) -> list[list[Change]]:
    """최신순 저장 기록을 같은 순서의 변경 목록으로 바꾼다."""
    known: dict[str, str] = {}
    saves: list[list[Change]] = []
    for save in reversed(_read_saves(rows, activity_id, place)):
        changes = []
        for item in save:
            block_id = str(item["block_id"])
            parts = item["path"].split(SEPARATOR)
            text = parts[-1]
            category = parts[1] if len(parts) > 2 else None
            experience = parts[2] if len(parts) > 3 else None
            changes.append(
                Change(block_id, item["action"], category, text, known.get(block_id), experience)
            )
            known[block_id] = text
            # 하위 블록의 경로로 그때의 활동 이름도 알 수 있다.
            known[activity_id] = parts[0]
        saves.append(changes)
    return saves[::-1]


def difference(before: str, after: str) -> str:
    """긴 문장은 달라진 낱말과 바로 뒤 두 낱말만 보여 준다."""
    if max(len(before), len(after)) <= CLIP_CHARS:
        return f"'{before}' → '{after}'"
    old, new = before.split(), after.split()
    spans: list[list[int]] = []
    for tag, i, j, k, m in SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if tag == "equal":
            continue
        if spans and i - spans[-1][1] <= 2:
            # 가까이 붙은 변경은 하나로 보여 준다.
            spans[-1][1], spans[-1][3] = j, m
        else:
            spans.append([i, j, k, m])
    return ", ".join(
        f"'{clip(' '.join(old[i : j + 2]))}' → '{clip(' '.join(new[k : m + 2]))}'"
        for i, j, k, m in spans
    )


def describe(change: Change, activity_id: str, present: Collection[str] = ()) -> str:
    """AI가 답에 그대로 옮길 수 있는 한 줄 설명. present는 지금 맵에 있는 문장이다."""
    if change.block_id == activity_id:
        name = difference(change.before, change.text) if change.before else f"'{change.text}'"
        return f"활동 이름 수정: {name}"
    place = f"{change.category}의 " if change.category else "카테고리 "
    if change.action == "update" and change.before and change.before != change.text:
        kind = "내용" if change.category else "이름"
        return f"{place}{kind} 수정: {difference(change.before, change.text)}"
    if change.action == "move":
        return f"'{clip(change.text)}'을 {change.category or '활동 바로 아래'}(으)로 이동"
    line = f"{place}'{clip(change.text)}' {ACTIONS[change.action]}"
    if change.action == "delete" and change.text in present:
        line += " (지금 맵에 같은 문장이 있음)"
    return line


def summarize(
    saves: Sequence[Sequence[Change]],
    activity_id: str,
    blanks: Collection[str] = (),
    present: Collection[str] = (),
) -> dict[str, list[str]]:
    """변경을 블록별 최종 결과로 합친다. 바꿨다가 되돌린 것과 빈칸 안내 문구(blanks)는 뺀다."""
    history: dict[str, list[Change]] = {}
    for save in reversed(saves):
        for change in save:
            history.setdefault(change.block_id, []).append(change)
    edited: list[tuple[int, str]] = []
    added: list[Change] = []
    order = {id(change): n for n, save in enumerate(saves) for change in save}
    for changes in history.values():
        first, last = changes[0], changes[-1]
        if last.action == "delete":
            edited.append((order[id(last)], describe(last, activity_id, present)))
            continue
        fresh = first.action == "add"
        before = first.text if fresh else first.before
        if fresh and first.text not in blanks:
            added.append(first)
        # 앞선 기록을 읽지 못한 수정은 바꾼 뒤 내용만 알린다. 옮기기만 했으면 수정이 아니다.
        edited_text = before != last.text and (
            before is not None or any(change.action == "update" for change in changes)
        )
        if edited_text:
            merged = Change(last.block_id, "update", last.category, last.text, before)
            edited.append((order[id(last)], describe(merged, activity_id)))
        moves = [change for change in changes if change.action == "move"]
        if moves:
            edited.append((order[id(moves[-1])], describe(moves[-1], activity_id)))
    if len(added) <= ADDED_LINES:
        lines = [f"{c.category or '새 카테고리'}: {clip(c.text)}" for c in added]
    else:
        names = [c.experience for c in added if c.experience and c.experience not in blanks]
        names += [f"새 카테고리 '{c.text}'" for c in added if not c.category]
        lines = [clip(name) for name in dict.fromkeys(names)] or [
            f"{name}에 새 문장" for name in dict.fromkeys(c.category for c in added)
        ]
    return {"edited": [line for _, line in sorted(edited)], "added": lines}


def is_today(when: datetime) -> bool:
    return when.astimezone(KST).date() == datetime.now(KST).date()


@dataclass(frozen=True)
class DeletedText:
    """저장 기록에 남은 삭제 문장과 삭제 당시 위치."""

    block_id: str
    path: str
    is_latest_save: bool
    has_children: bool
    # 몇 번째 최근 저장에서 지웠는지. 함께 지운 문장은 같은 값이다.
    save: int = 0


def _deleted_with_children(saves: Sequence[Sequence[dict]], activity_id: str) -> set[int]:
    """삭제할 때 아래에 다른 내용이 남아 있던 기록을 고른다. 먼저 옮기거나 지운 내용은 세지 않는다."""
    live: dict[str, str] = {}
    found: set[int] = set()
    for save in reversed(saves):
        gone: list[str] = []
        for item in save:
            block_id, path = str(item["block_id"]), item["path"].partition(SEPARATOR)[2]
            if block_id == activity_id:
                continue
            if item["action"] == "delete":
                if any(other.startswith(path + SEPARATOR) for other in live.values()):
                    found.add(id(item))
                gone.append(path)
                continue
            before = live.get(block_id)
            if before is not None and before != path:
                # 상위를 옮기거나 이름을 바꾸면 하위 경로도 함께 바뀐다.
                for key, other in live.items():
                    if other.startswith(before + SEPARATOR):
                        live[key] = path + other[len(before) :]
            live[block_id] = path
        # 한 번에 함께 지운 하위 내용까지 세도록 저장 하나가 끝난 뒤에 뺀다.
        live = {
            key: other
            for key, other in live.items()
            if not any(other == path or other.startswith(path + SEPARATOR) for path in gone)
        }
    return found


class DeletedTextReader:
    """현재 사용자·활동의 저장 기록에서 삭제한 문장을 최신순으로 찾는다."""

    def __init__(self, pool: asyncpg.Pool | asyncpg.Connection):
        self._pool = pool

    async def __call__(self, user_id: str, activity_id: str) -> list[DeletedText]:
        rows = await self._pool.fetch(
            """SELECT result FROM ai_commit_request WHERE user_id=$1 AND block_id=$2
                ORDER BY created_at DESC, request_id DESC LIMIT $3""",
            int(user_id),
            int(activity_id),
            LEDGER_ROWS,
        )
        place = await read_activity_place(self._pool, user_id, activity_id)
        saves = _read_saves(rows, activity_id, place)
        with_children = _deleted_with_children(saves, activity_id)
        return [
            DeletedText(
                str(item["block_id"]),
                item["path"],
                index == 0,
                id(item) in with_children,
                index,
            )
            for index, save in enumerate(saves)
            for item in save
            if item["action"] == "delete"
        ]
