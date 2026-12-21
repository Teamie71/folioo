"""프로그램 설명: 사용자 원문과 AI 답변 저장·조회

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | 대화 조회 저장소 이관 [FO-246] |
| 2026.12.16 | 최진혁 | 직전 1턴 조회·원문 선저장·답변 갱신 추가 [FO-247] |
| 2026.12.17 | 최진혁 | 요청별 단일 메시지 조회·저장으로 단순화 [FO-247] |
| 2026.12.21 | 최진혁 | 대화 기록 조회에 요청의 선택 결과 포함 [FO-252] |
| 2026.12.21 | 최진혁 | 대화 기록 조회에 읽지 못한 첨부 ID 포함 [FO-252] |
| 2026.12.21 | 최진혁 | 재시도 시 같은 행을 답변 전 상태로 되돌림 [FO-252] |

## 역할

사용자·세션별 대화를 조회하고, 요청 트랜잭션 내부에서 원문과 최종 답변을 저장한다.

## 구현 상태

TurnRepository가 요청과 같은 트랜잭션에서 원문 선저장·답변 갱신을 호출한다.

이관 출처: experience_map/repository.py. 원본 작성자·최초 작성일은 미확인이다.
원본 FO-245 정리 및 FO-246 인증 참조 전환 이력을 유지한 기반이다.
"""

import json
import uuid
from typing import Any, Literal

import asyncpg

from features.experience_agent.storage.models import MessageRow

MESSAGE_COLUMNS = """
    id, request_id, user_message, ai_responses, attachments,
    status, can_revert, channel, created_at
"""


class MessageRepository:
    """대화 조회와 트랜잭션 내부의 원문·답변 저장을 담당한다."""

    def __init__(self, pool: asyncpg.Pool | asyncpg.Connection) -> None:
        self._pool = pool

    async def get_message(
        self, user_id: str, session_id: str, request_id: str
    ) -> MessageRow | None:
        """같은 사용자·세션·요청에 연결된 대화 한 행을 읽는다."""
        record = await self._pool.fetchrow(
            f"SELECT {MESSAGE_COLUMNS} FROM ai_experience_message "
            "WHERE user_id=$1 AND session_id=$2 AND request_id=$3",
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
        )
        return MessageRow.from_record(record) if record else None

    async def _insert_pending(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        user_message: str | None,
        attachments: list[dict[str, Any]],
        channel: str,
    ) -> MessageRow:
        """요청 확보 트랜잭션 안에서 원문을 한 번 저장하고 정수 ID를 반환한다."""
        record = await self._pool.fetchrow(
            f"""
            INSERT INTO ai_experience_message
                (user_id, session_id, request_id, user_message, attachments, status, channel)
            VALUES ($1, $2, $3, $4, $5::jsonb, 'running', $6)
            RETURNING {MESSAGE_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
            user_message,
            json.dumps(attachments, ensure_ascii=False),
            channel,
        )
        return MessageRow.from_record(record)

    async def _finish(
        self,
        user_id: str,
        session_id: str,
        request_id: str,
        *,
        status: Literal["completed", "failed"],
        ai_responses: list[str],
        can_revert: bool | None,
    ) -> MessageRow | None:
        """실행권을 확인한 종료 트랜잭션에서 같은 행의 응답·상태만 갱신한다."""
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_message
               SET ai_responses=$4::jsonb, status=$5, can_revert=$6
             WHERE user_id=$1 AND session_id=$2 AND request_id=$3 AND status='running'
            RETURNING {MESSAGE_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
            json.dumps(ai_responses, ensure_ascii=False),
            status,
            can_revert,
        )
        return MessageRow.from_record(record) if record else None

    async def _reopen(self, user_id: str, session_id: str, request_id: str) -> MessageRow | None:
        """재시도 확보 트랜잭션에서 실패한 행을 답변 전(running)으로 되돌린다. 원문·첨부는 유지."""
        record = await self._pool.fetchrow(
            f"""
            UPDATE ai_experience_message
               SET ai_responses='[]'::jsonb, status='running', can_revert=NULL
             WHERE user_id=$1 AND session_id=$2 AND request_id=$3 AND status='failed'
            RETURNING {MESSAGE_COLUMNS}
            """,
            int(user_id),
            uuid.UUID(session_id),
            uuid.UUID(request_id),
        )
        return MessageRow.from_record(record) if record else None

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
            SELECT m.id, m.request_id, m.user_message, m.ai_responses,
                   m.attachments, m.status, m.can_revert, m.channel, m.created_at,
                   r.input_meta->'selection_result' AS selection_result,
                   r.input_meta->'failed_attachment_ids' AS failed_attachment_ids
              FROM ai_experience_message m
              LEFT JOIN ai_experience_request r
                ON r.user_id = m.user_id AND r.request_id = m.request_id
             WHERE m.user_id = $1 AND m.session_id = $2
               AND ($3::bigint IS NULL OR m.id > $3)
             ORDER BY m.id ASC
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
