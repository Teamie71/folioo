"""프로그램 설명: 세션·메시지·요청 데이터 형식

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | 세션·대화·요청 자료형 이관 [FO-246] |
| 2026.12.16 | 최진혁 | 활동 버전과 선저장 메시지 상태 반영 [FO-247] |
| 2026.12.21 | 최진혁 | 대화 기록에 요청의 선택 결과 포함 [FO-252] |
| 2026.12.21 | 최진혁 | 대화 기록에 읽지 못한 첨부 ID 포함 [FO-252] |

## 역할

기존 세션·요청·메시지 행을 Python 자료형으로 변환한다.

## 구현 상태

기존 기록 형식과 선택적 활동 버전·선저장 메시지 상태를 읽는다.

이관 출처: experience_map/repository.py. 원본 작성자·최초 작성일은 미확인이다.
원본 FO-245 정리 및 FO-246 인증 참조 전환 이력을 유지한 기반이다.
"""

import json
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

import asyncpg


def _as_dict(value: Any) -> dict[str, Any] | None:
    """asyncpg가 jsonb를 문자열로 돌려주는 경우를 흡수한다."""
    if value is None:
        return None
    if isinstance(value, str):
        return json.loads(value)
    return value


def _as_list(value: Any) -> list[Any]:
    """asyncpg가 jsonb 배열을 문자열로 돌려주는 경우를 흡수한다."""
    if value is None:
        return []
    if isinstance(value, str):
        return json.loads(value)
    return value


@dataclass(frozen=True)
class SessionRow:
    """`ai_experience_session` 한 행

    세션은 활동(`block_id`) 단위다 — 메인 서버 변경사항(2026-09-20)으로
    한 사용자가 활동마다 별도 세션을 가진다.
    """

    user_id: str
    session_id: str
    block_id: str
    active_gap: dict[str, Any] | None

    @classmethod
    def from_record(cls, record: asyncpg.Record) -> "SessionRow":
        return cls(
            user_id=str(record["user_id"]),
            session_id=str(record["session_id"]),
            block_id=str(record["block_id"]),
            active_gap=_as_dict(record["active_gap"]),
        )


@dataclass(frozen=True)
class RequestRow:
    """`ai_experience_request` 한 행"""

    user_id: str
    session_id: str
    request_id: str
    request_hash: str
    status: str
    failed_node: str | None = None
    retryable: bool = False
    retry_expires_at: datetime | None = None
    lease_expires_at: datetime | None = None
    owner_token: str | None = None
    """현재 실행권을 가진 worker 의 표식. 상태를 바꾸려면 이 값을 알아야 한다."""

    cancel_requested: bool = False
    """기존 요청 행의 취소 표시. 활동 삭제 후 독립 취소 통지는 별도 구현한다."""

    base_map_version: int | None = None
    committed_version: int | None = None
    base_activity_version: int | None = None
    committed_activity_version: int | None = None
    input_meta: dict[str, Any] | None = None
    result: dict[str, Any] | None = None
    suggestion: dict[str, Any] | None = None
    error: dict[str, Any] | None = None
    fallback_message: str | None = None
    """fallback으로 끝난 요청의 안내 문구. result·suggestion이 둘 다 없을 때만
    쓴다 — 그래야 재연결·멱등 재생 시에도 fallback 안내가 사라지지 않는다."""

    @classmethod
    def from_record(cls, record: asyncpg.Record) -> "RequestRow":
        return cls(
            user_id=str(record["user_id"]),
            session_id=str(record["session_id"]),
            request_id=str(record["request_id"]),
            request_hash=record["request_hash"],
            status=record["status"],
            failed_node=record["failed_node"],
            retryable=record["retryable"],
            retry_expires_at=record["retry_expires_at"],
            lease_expires_at=record["lease_expires_at"],
            owner_token=str(record["owner_token"]) if record["owner_token"] else None,
            cancel_requested=bool(record["cancel_requested"]),
            base_map_version=record["base_map_version"],
            committed_version=record["committed_version"],
            base_activity_version=record["base_activity_version"],
            committed_activity_version=record["committed_activity_version"],
            input_meta=_as_dict(record["input_meta"]),
            result=_as_dict(record["result"]),
            suggestion=_as_dict(record["suggestion"]),
            error=_as_dict(record["error"]),
            fallback_message=record["fallback_message"],
        )


@dataclass(frozen=True)
class MessageRow:
    """`ai_experience_message` 한 행"""

    id: int
    """기존 정수형 메시지 ID. 현재 대화 조회의 커서로 사용한다."""

    request_id: str
    user_message: str | None
    ai_responses: list[str]
    attachments: list[dict[str, Any]]
    """첨부 ID·파일명·형식 목록. 과거 기록에는 ID가 없을 수 있다."""

    status: str
    """선저장 중 'running', 종료 후 'completed' 또는 'failed'."""

    can_revert: bool | None
    """커밋 시점에 되돌리기가 가능했는지. 실패한 턴은 `None`이다. 그 뒤 실제로
    되돌렸는지는 메인 서버(`POST /revert`)만 알아 추적하지 않는다."""

    created_at: datetime

    channel: str = "WEB"
    """메시지를 남긴 채널. `WEB` 또는 `KAKAO`."""

    selection_result: dict[str, Any] | None = None
    """경험 선택이 끝난 요청의 화면용 선택 결과. 대화 기록 조회에서만 채운다."""

    failed_attachment_ids: list[str] = field(default_factory=list)
    """이 요청에서 읽지 못한 첨부 ID. 대화 기록 조회에서만 채운다."""

    @classmethod
    def from_record(cls, record: asyncpg.Record) -> "MessageRow":
        return cls(
            id=record["id"],
            request_id=str(record["request_id"]),
            user_message=record["user_message"],
            ai_responses=_as_list(record["ai_responses"]),
            attachments=_as_list(record["attachments"]),
            status=record["status"],
            can_revert=record["can_revert"],
            created_at=record["created_at"],
            channel=record["channel"],
            selection_result=_as_dict(record["selection_result"])
            if "selection_result" in record.keys()
            else None,
            failed_attachment_ids=[str(item) for item in _as_list(record["failed_attachment_ids"])]
            if "failed_attachment_ids" in record.keys()
            else [],
        )
