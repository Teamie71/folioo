"""프로그램 설명: 아직 이관하지 않은 읽기 전용 맵 저장소

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 세션·대화·요청 저장소를 새 패키지로 분리, 맵 읽기만 유지 |
| 2026.12.15 | 최진혁 | FO-245: 옛 메모리 맵 조회 분기 및 요청 기록의 기본 30일 삭제 함수 제거 |

세션·대화·요청은 experience_agent/storage로 이관했다.
맵 조회는 integrations/map_reader 이관 단계에서 별도로 옮긴다.
"""

import asyncpg

from features.experience_map.map_context import (
    ExperienceMapSnapshot,
    MapBlockRow,
    build_map_snapshot,
)


class ExperienceMapRepository:
    """맵 원본을 읽는 임시 저장소. AI 대화·요청 상태를 관리하지 않는다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def get_map_snapshot(self, user_id: str) -> ExperienceMapSnapshot:
        """사용자의 최신 경험 맵을 읽어 LLM 안전 snapshot으로 만든다."""
        version = await self._pool.fetchval(
            "SELECT map_version FROM experience_map WHERE user_id = $1", int(user_id)
        )
        if version is None:
            from features.experience_agent.errors import MapNotInitializedError

            raise MapNotInitializedError()
        records = await self._pool.fetch(
            """
            SELECT b.id, b.parent_id, b.level, b.kind, b.position, b.content,
                   COALESCE(b.placeholder, k.placeholder) AS placeholder,
                   k.is_text_editable, k.is_deletable
              FROM block b JOIN block_kind k ON k.kind = b.kind
             WHERE b.user_id = $1
             ORDER BY b.level, b.parent_id, b.position, b.id
            """,
            int(user_id),
        )
        rows = [
            MapBlockRow(
                block_id=str(record["id"]),
                parent_id=str(record["parent_id"]) if record["parent_id"] else None,
                level=record["level"],
                kind=record["kind"],
                position=record["position"],
                content=record["content"],
                placeholder=record["placeholder"],
                is_text_editable=record["is_text_editable"],
                is_deletable=record["is_deletable"],
            )
            for record in records
        ]
        return build_map_snapshot(rows, map_version=int(version))
