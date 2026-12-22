"""프로그램 설명: 저장 기록에서 무엇이 어떻게 바뀌었는지 읽기

저장 기록에는 바뀐 뒤의 위치와 문장만 있어, 바꾸기 전 문장은 같은 블록의 앞선 기록에서 찾는다.
앞선 기록이 없으면 바꾸기 전 내용을 지어내지 않는다.

작성자: 최진혁
최초 작성일: 2026.12.22
"""

import json
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher

import asyncpg

KST = timezone(timedelta(hours=9))
# 바꾸기 전 문장과 삭제한 문장을 찾으려고 함께 읽을 앞선 기록 수.
LEDGER_ROWS = 100
CLIP_CHARS = 80
# 새로 정리한 내용이 이보다 많으면 문장 대신 경험 이름만 보여 준다.
ADDED_LINES = 3
SEPARATOR = " > "
ACTIONS = {"add": "추가", "update": "수정", "move": "이동", "delete": "삭제"}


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


def read_changes(rows: Sequence, activity_id: str) -> list[list[Change]]:
    """최신순 저장 기록을 같은 순서의 변경 목록으로 바꾼다."""
    known: dict[str, str] = {}
    saves: list[list[Change]] = []
    for row in reversed(rows):
        changes = []
        for item in _applied(row["result"]):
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
        # 앞선 기록이 없는 첫 저장은 새로 정리해 넣은 내용으로 본다.
        fresh = first.action == "add" or (first.before is None and first.block_id != activity_id)
        before = first.text if fresh else first.before
        if fresh and first.text not in blanks:
            added.append(first)
        if before != last.text:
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
        saves = [_applied(row["result"]) for row in rows]
        paths = [item["path"] for save in saves for item in save]
        return [
            DeletedText(
                str(item["block_id"]),
                item["path"],
                index == 0,
                any(path.startswith(item["path"] + SEPARATOR) for path in paths),
            )
            for index, save in enumerate(saves)
            for item in save
            if item["action"] == "delete"
        ]
