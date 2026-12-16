"""프로그램 설명: 사용자 원문과 AI 답변 저장·조회

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | 대화 조회 저장소 이관 [FO-246] |
| 2026.12.16 | 최진혁 | Context용 직전 1턴 조회 추가 [FO-247] |

## 역할

사용자·세션별 기존 대화 기록을 순서와 다음 커서를 유지해 조회한다.

## 구현 상태

조회만 이관했다. 기존 save_message는 가져오지 않으며 원문 선저장·ID 반환·답변 갱신은 DB 계약 확인 후 구현한다.

이관 출처: experience_map/repository.py. 원본 작성자·최초 작성일은 미확인이다.
원본 FO-245 정리 및 FO-246 인증 참조 전환 이력을 유지한 기반이다.
"""

import uuid

import asyncpg

from features.experience_agent.storage.models import MessageRow


class MessageRepository:
    """기존 대화의 원문·답변·첨부 참조를 읽는다."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def get_previous_turn(
        self,
        user_id: str,
        session_id: str,
        *,
        activity_id: str,
        before_message_id: int,
        exclude_request_id: str,
    ) -> MessageRow | None:
        """현재 메시지 소속을 확인하고 그 이전의 종료 턴 한 건만 읽는다."""
        if before_message_id < 1:
            raise ValueError("before_message_id는 1 이상이어야 합니다.")
        record = await self._pool.fetchrow(
            """
            SELECT previous_turn.*
              FROM ai_experience_message AS current_turn
              JOIN ai_experience_session AS s
                ON s.user_id = current_turn.user_id AND s.session_id = current_turn.session_id
              LEFT JOIN LATERAL (
                  SELECT m.id, m.request_id, m.user_message, m.ai_responses,
                         m.attachments, m.status, m.can_revert, m.channel, m.created_at
                    FROM ai_experience_message AS m
                   WHERE m.user_id = current_turn.user_id
                     AND m.session_id = current_turn.session_id
                     AND m.id < current_turn.id AND m.request_id <> current_turn.request_id
                     AND m.status IN ('completed', 'failed')
                   ORDER BY m.id DESC
                   LIMIT 1
              ) AS previous_turn ON true
             WHERE current_turn.user_id = $1 AND current_turn.session_id = $2
               AND s.block_id = $3 AND current_turn.id = $4 AND current_turn.request_id = $5
            """,
            int(user_id),
            uuid.UUID(session_id),
            int(activity_id),
            before_message_id,
            uuid.UUID(exclude_request_id),
        )
        if record is None:
            raise ValueError("현재 메시지의 사용자·세션·활동·요청 연결이 일치하지 않습니다.")
        return MessageRow.from_record(record) if record["id"] is not None else None

    async def list_messages(
        self,
        user_id: str,
        session_id: str,
        *,
        cursor: int | None,
        limit: int,
    ) -> tuple[list[MessageRow], int | None]:
        """세션의 대화 메시지를 `id` 오름차순으로 커서 페이징해 반환한다.

        Returns:
            (조회된 행, 다음 커서). `limit`보다 1개 더 가져와 실제로 다음
            페이지가 있는지 확인한다 — 단순히 이번 페이지가 `limit`만큼
            꽉 찼는지만 보면, 마지막 페이지가 우연히 `limit`과 같은 개수로
            끝날 때도 존재하지 않는 다음 페이지를 가리키는 커서를 돌려주게
            된다.
        """
        if limit < 1:
            raise ValueError("limit은 1 이상이어야 합니다.")
        records = await self._pool.fetch(
            """
            SELECT id, request_id, user_message, ai_responses,
                   attachments, status, can_revert, channel, created_at
              FROM ai_experience_message
             WHERE user_id = $1 AND session_id = $2
               AND ($3::bigint IS NULL OR id > $3)
             ORDER BY id ASC
             LIMIT $4
            """,
            int(user_id),
            uuid.UUID(session_id),
            cursor,
            limit + 1,
        )
        rows = [MessageRow.from_record(record) for record in records[:limit]]
        next_cursor = rows[-1].id if len(records) > limit else None
        return rows, next_cursor
