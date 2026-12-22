"""프로그램 설명: 경험정리 조회용 맵 읽기

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 사용자 맵 블록·맵 버전·활동 버전을 한 읽기 시점에서 조회, 트리 순서·경로·소속 활동 계산, 기본 카테고리·미분류 그룹 표시 이름, 경로 이름 길이 제한, 바로 아래 블록 조회, 내부 kind 대신 읽기 쉬운 블록 종류 [FO-250] |

## 역할

메인 서버가 소유한 맵 테이블(block·block_kind·experience_meta·experience_map)을 읽기만 한다.
블록 내용과 두 버전은 같은 repeatable-read 트랜잭션에서 가져와 서로 어긋나지 않게 한다.
경로·소속 활동은 부모 관계로 계산하며 LLM이 추측하지 않는다.

블록 내용은 최대 500자이고 사용자 맵은 수백 블록 규모라 한 번에 읽어 Python에서 고른다.
맵이 크게 늘면 범위별 SQL 조회로 나눈다.
"""

from collections.abc import Iterable
from dataclasses import dataclass, field

import asyncpg

from features.experience_agent.errors import MapNotInitializedError

ACTIVITY_KIND = "EXPERIENCE"
# 기본 카테고리·미분류 그룹은 content가 비어 있고 화면 이름은 메인 서버가 정한다.
# 메인 서버 section-kind.enum.ts의 SECTION_KIND_LABEL과 같은 값을 유지한다.
FIXED_LABELS = {
    "GROUP_UNCATEGORIZED": "미분류",
    "SECTION_DETAIL": "상세정보",
    "SECTION_ACHIEVEMENT": "주요성과",
    "SECTION_TASK": "담당업무",
    "SECTION_PROBLEM_SOLVING": "문제해결",
    "SECTION_LEARNING": "배운 점",
}


PATH_NAME_CHARS = 40


def _short(name: str | None) -> str | None:
    if name is None or len(name) <= PATH_NAME_CHARS:
        return name
    return name[:PATH_NAME_CHARS].rstrip() + "…"


@dataclass(frozen=True)
class LookupBlock:
    block_id: str
    parent_id: str | None
    level: int
    kind: str
    position: int
    content: str | None
    is_text_editable: bool
    is_deletable: bool

    @property
    def label(self) -> str | None:
        """화면에 보이는 이름. 내용이 없으면 기본 카테고리·미분류 그룹의 고정 이름을 쓴다."""
        if self.content:
            return self.content
        return FIXED_LABELS.get(self.kind)

    @property
    def type(self) -> str:
        """AI가 답에 옮겨 써도 어색하지 않은 블록 종류. 내부 kind 코드는 결과에 내보내지 않는다."""
        if self.level == 1:
            return "그룹"
        if self.kind == ACTIVITY_KIND:
            return "활동"
        if self.level == 3:
            return "카테고리"
        return "내용"


@dataclass
class MapView:
    """한 읽기 시점의 사용자 맵. 트리 순서는 같은 부모 안에서 position, id 순서다."""

    map_version: int
    blocks: dict[str, LookupBlock]
    activity_versions: dict[str, int]
    _children: dict[str | None, list[LookupBlock]] = field(default_factory=dict, repr=False)

    def __post_init__(self) -> None:
        for block in self.blocks.values():
            # 부모가 사용자 맵에 없는 블록은 트리에 붙이지 않는다.
            parent = block.parent_id if block.parent_id in self.blocks else None
            if block.parent_id is not None and parent is None:
                continue
            self._children.setdefault(parent, []).append(block)
        for children in self._children.values():
            children.sort(key=lambda block: (block.position, int(block.block_id)))

    def subtree(self, roots: Iterable[LookupBlock]) -> list[LookupBlock]:
        """루트부터 트리 순서(앞쪽 우선)로 펼친다. 잘못된 순환 참조는 한 번만 방문한다."""
        ordered: list[LookupBlock] = []
        seen: set[str] = set()
        stack = list(reversed(list(roots)))
        while stack:
            block = stack.pop()
            if block.block_id in seen:
                continue
            seen.add(block.block_id)
            ordered.append(block)
            stack.extend(reversed(self._children.get(block.block_id, [])))
        return ordered

    def children_of(self, block: LookupBlock) -> list[LookupBlock]:
        return list(self._children.get(block.block_id, []))

    def ordered(self) -> list[LookupBlock]:
        return self.subtree(self._children.get(None, []))

    def ancestors(self, block: LookupBlock) -> list[LookupBlock]:
        """가장 위 그룹부터 부모까지 순서대로 반환한다."""
        chain: list[LookupBlock] = []
        seen = {block.block_id}
        current = self.blocks.get(block.parent_id or "")
        while current is not None and current.block_id not in seen:
            seen.add(current.block_id)
            chain.append(current)
            current = self.blocks.get(current.parent_id or "")
        return list(reversed(chain))

    def activity_of(self, block: LookupBlock) -> str | None:
        """블록이 속한 활동 ID. 그룹처럼 활동 밖의 블록은 None이다."""
        for item in (*self.ancestors(block), block):
            if item.kind == ACTIVITY_KIND:
                return item.block_id
        return None

    def path_of(self, block: LookupBlock) -> list[dict]:
        """그룹부터 이 블록까지의 ID·종류·화면 이름. 이름이 없는 빈 블록은 null로 둔다.

        경로는 위치 확인용이라 긴 내용 블록 이름은 앞부분만 둔다. 원문은 각 결과의 content에 있다.
        """
        return [
            {"block_id": item.block_id, "type": item.type, "name": _short(item.label)}
            for item in (*self.ancestors(block), block)
        ]


class MapLookupRepository:
    """경험정리 조회 전용 읽기 저장소. 맵을 수정하지 않는다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def read_map(self, user_id: int) -> MapView:
        """맵 버전·블록·활동 버전을 같은 읽기 전용 repeatable-read 트랜잭션에서 읽는다."""
        async with (
            self._pool.acquire() as conn,
            conn.transaction(isolation="repeatable_read", readonly=True),
        ):
            version = await conn.fetchval(
                "SELECT map_version FROM experience_map WHERE user_id=$1", user_id
            )
            if version is None:
                raise MapNotInitializedError()
            rows = await conn.fetch(
                """SELECT b.id, b.parent_id, b.level, b.kind::text AS kind, b.position, b.content,
                          k.is_text_editable, k.is_deletable
                     FROM block b JOIN block_kind k ON k.kind=b.kind
                    WHERE b.user_id=$1""",
                user_id,
            )
            versions = await conn.fetch(
                """SELECT m.block_id, m.activity_version
                     FROM experience_meta m JOIN block b ON b.id=m.block_id
                    WHERE b.user_id=$1 AND b.kind=$2""",
                user_id,
                ACTIVITY_KIND,
            )
        blocks = {
            str(row["id"]): LookupBlock(
                block_id=str(row["id"]),
                parent_id=str(row["parent_id"]) if row["parent_id"] is not None else None,
                level=row["level"],
                kind=row["kind"],
                position=row["position"],
                content=row["content"],
                is_text_editable=row["is_text_editable"],
                is_deletable=row["is_deletable"],
            )
            for row in rows
        }
        return MapView(
            map_version=int(version),
            blocks=blocks,
            activity_versions={
                str(row["block_id"]): int(row["activity_version"]) for row in versions
            },
        )
