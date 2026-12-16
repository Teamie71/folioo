"""프로그램 설명: 활동별 세션과 gap 질문 저장

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-246: 세션·대화 조회·요청 저장소 기반 선별 이관 |

## 역할

활동별 세션 생성·소유권 조회·보완 질문 저장을 담당한다.

## 구현 상태

기존 DB와 세션·gap 형식을 유지한다. 새 gap 유효성 판단은 실행 계층에서 연결한다.

이관 출처: experience_map/repository.py. 원본 작성자·최초 작성일은 미확인이다.
원본 FO-245 정리 및 FO-246 인증 참조 전환 이력을 유지한 기반이다.
"""

import json
import uuid
from typing import Any

import asyncpg

from features.experience_agent.storage.models import SessionRow


class SessionRepository:
    """활동별 세션과 보완 질문을 공통 DB 풀로 관리한다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def get_or_create_session(self, user_id: str, block_id: str) -> SessionRow:
        """사용자·활동 조합의 세션을 반환한다. 없으면 만든다.

        세션은 활동 단위다(메인 서버 변경사항 2026-09-20) — 사용자당 활동마다
        세션이 하나씩이다. 여러 worker가 동시에 호출해도 `ON CONFLICT`로
        하나만 삽입되고 나머지는 기존 행을 받는다.
        """
        record = await self._pool.fetchrow(
            """
            INSERT INTO ai_experience_session (user_id, block_id, session_id)
                 VALUES ($1, $2, $3)
            ON CONFLICT (user_id, block_id) DO UPDATE
                    SET updated_at = now()
              RETURNING user_id, session_id, block_id, active_gap
            """,
            int(user_id),
            int(block_id),
            uuid.uuid4(),
        )
        return SessionRow.from_record(record)

    async def get_session(self, user_id: str, session_id: str) -> SessionRow | None:
        """세션을 조회한다. **소유자가 아니면 `None`이다.**"""
        record = await self._pool.fetchrow(
            """
            SELECT user_id, session_id, block_id, active_gap
              FROM ai_experience_session
             WHERE user_id = $1 AND session_id = $2
            """,
            int(user_id),
            uuid.UUID(session_id),
        )
        return SessionRow.from_record(record) if record else None

    async def save_active_gap(
        self, user_id: str, session_id: str, gap: dict[str, Any] | None
    ) -> None:
        """직전 턴의 gap을 저장한다. gap이 없으면 `None`으로 비운다 (5-10).

        세션이 활동 단위로 분리된 뒤로는 `user_id`만으로 갱신 대상을 특정할
        수 없다 — 반드시 `session_id`도 함께 지정한다.
        """
        await self._pool.execute(
            """
            UPDATE ai_experience_session
               SET active_gap = $3::jsonb, updated_at = now()
             WHERE user_id = $1 AND session_id = $2
            """,
            int(user_id),
            uuid.UUID(session_id),
            json.dumps(gap, ensure_ascii=False) if gap is not None else None,
        )
