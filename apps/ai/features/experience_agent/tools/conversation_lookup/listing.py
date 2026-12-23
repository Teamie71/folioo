"""프로그램 설명: 사용자가 한 말을 활동별 시간순 목록으로 만들기

단어가 맞는 발언만 고르지 않고 모두 담아 모델이 뜻으로 고르게 한다.

작성자: 최진혁
최초 작성일: 2026.12.22
"""

import re
import unicodedata
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID

from pydantic import JsonValue

from features.experience_agent.agent.state import SourceEvidence
from features.experience_agent.storage.conversations import ConversationSession
from features.experience_agent.storage.models import MessageRow

KST = timezone(timedelta(hours=9))
# 이보다 많으면 목록 대신 검색 결과를 나눠 돌려준다.
LIST_MAX_ROWS = 1000
LIST_MAX_ITEMS = 500
# 이 길이까지 원문 그대로, 더 길면 일부만 담고 read로 전체를 읽게 한다.
LIST_FULL_TEXT_CHARS = 400
LIST_NOTICE = (
    "activities는 사용자가 채팅에서 한 말을 활동별로 빠짐없이 시간순으로 담은 목록입니다. "
    "단어가 같은지가 아니라 뜻으로 고르세요. 맨 앞이 처음 한 말입니다. "
    "무엇을 말했는지 물으면 그 내용을 직접 말한 발언의 원문으로 답하세요. "
    "'뭐라고 했지?'처럼 전에 물어본 말이나 수정·삭제 요청은 답이 아닙니다. "
    "text_complete가 false가 아니면 원문이 모두 있으니 read를 다시 부르지 마세요. "
    "목록에 없으면 말한 기록이 없다고 답하세요."
)
_SPACE = re.compile(r"\s+")


@dataclass
class _Item:
    message: MessageRow
    session_id: UUID
    last_at: datetime
    count: int = 1


def kst(when: datetime) -> str:
    return when.astimezone(KST).strftime("%Y-%m-%d %H:%M")


def _unique(rows: Sequence[tuple[UUID, MessageRow]]) -> list[_Item]:
    """같은 활동에서 되풀이한 같은 말은 처음 한 자리에 하나로 묶는다. 첨부가 있으면 파일이 다를 수 있어 묶지 않는다."""
    items: list[_Item] = []
    seen: dict[tuple[UUID, str, str], _Item] = {}
    for session_id, message in rows:
        text = _SPACE.sub("", unicodedata.normalize("NFKC", message.user_message or ""))
        key = (session_id, message.status, text)
        if not message.attachments and (same := seen.get(key)):
            same.count += 1
            same.last_at = message.created_at
            continue
        item = _Item(message, session_id, message.created_at)
        items.append(item)
        if not message.attachments:
            seen[key] = item
    return items


def build_list(
    rows: Sequence[tuple[UUID, MessageRow]],
    sessions: dict[UUID, ConversationSession],
    current_activity_id: str,
    shorten: Callable[[str], str],
) -> tuple[list[JsonValue], list[SourceEvidence], int] | None:
    """활동별 목록·원문 출처·발언 수를 만든다. 한 번에 담기 많으면 None을 돌려준다."""
    items = _unique(rows)
    if len(items) > LIST_MAX_ITEMS:
        return None
    grouped: dict[UUID, list[JsonValue]] = {}
    sources: list[SourceEvidence] = []
    for item in items:
        message, text = item.message, item.message.user_message or ""
        entry: dict[str, JsonValue] = {"message_id": message.id, "at": kst(message.created_at)}
        if len(text) > LIST_FULL_TEXT_CHARS:
            entry |= {"text": shorten(text), "text_complete": False, "text_length": len(text)}
        else:
            entry["text"] = text
            if text.strip():
                sources.append(
                    SourceEvidence(
                        source_id=f"message:{message.id}",
                        kind="message",
                        text=text,
                        location={
                            "message_id": message.id,
                            "request_id": message.request_id,
                            "activity_id": sessions[item.session_id].activity_id,
                        },
                    )
                )
        files: list[JsonValue] = [
            file["filename"]
            for file in message.attachments
            if isinstance(file, dict) and file.get("filename")
        ]
        if files:
            entry["attached_files"] = files
        if item.count > 1:
            entry |= {"said_count": item.count, "last_at": kst(item.last_at)}
        if message.status == "failed":
            entry["turn_status"] = "failed"
        grouped.setdefault(item.session_id, []).append(entry)
    # 지금 활동을 맨 앞에 두어 다른 활동의 말과 헷갈리지 않게 한다.
    ordered = sorted(
        grouped.items(), key=lambda pair: sessions[pair[0]].activity_id != current_activity_id
    )
    activities: list[JsonValue] = [
        {
            "activity_id": sessions[session_id].activity_id,
            "activity_name": sessions[session_id].activity_name,
            "is_current_activity": sessions[session_id].activity_id == current_activity_id,
            "messages": messages,
        }
        for session_id, messages in ordered
    ]
    return activities, sources, len(items)


__all__ = ["LIST_MAX_ROWS", "LIST_NOTICE", "build_list", "kst"]
