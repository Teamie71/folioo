"""프로그램 설명: 본인이 저장한 변경 이력을 DB에서 찾아 돌려주기

메인 서버가 확정한 저장 기록만 읽는다. 과거 결과가 지금 맵의 모습이라고 보지 않는다.
오래된 기록 중 활동 ID가 없는 것은 활동별 이력에서 빠진다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 이력에 바뀐 내용과 오늘 변경 요약 추가 [FO-256] |
| 2026.12.23 | 최진혁 | 오늘 변경이 많을 때 요약이 빠지거나 넘치지 않도록 수정 [FO-256] |
"""

import base64
import binascii
import json
from datetime import datetime
from uuid import UUID

import asyncpg

from common.http_client import MainServerError
from features.experience_agent.integrations.backend import _to_commit_result
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.map_change_lookup.changes import (
    KST,
    LEDGER_ROWS,
    describe,
    is_today,
    read_activity_place,
    read_changes,
    summarize,
)
from features.experience_agent.tools.map_change_lookup.tool import MapChangeLookupInput

# 저장 한 번에 보여 줄 변경 수. 나머지는 read_result로 읽는다.
CHANGE_LIMIT = 10
# 오늘 저장이 많을 때 요약에 담으려고 읽을 최대 기록 수.
TODAY_ROWS = 1000


def _cursor(payload: dict) -> str:
    return base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode()


def _decode_cursor(
    value: str, *, action: str, user_id: str, activity_id: str | None, request_id: str | None
) -> dict:
    try:
        if len(value) > 2048:
            raise ValueError
        payload = json.loads(base64.b64decode(value, altchars=b"-_", validate=True))
        if (
            not isinstance(payload, dict)
            or payload.get("action") != action
            or payload.get("user") != user_id
            or payload.get("activity") != activity_id
            or payload.get("request") != request_id
        ):
            raise ValueError
        return payload
    except (ValueError, TypeError, UnicodeDecodeError, binascii.Error):
        raise ToolDispatchError(
            "invalid_cursor", "조회 범위가 바뀌었거나 이어 읽기 정보가 올바르지 않습니다."
        ) from None


class MapChangeLookup:
    """메인 서버가 확정한 커밋 원장만 읽으며 현재 맵 상태로 해석하지 않는다."""

    def __init__(self, pool: asyncpg.Pool | asyncpg.Connection):
        self._pool = pool

    async def __call__(
        self, args: MapChangeLookupInput, context: ToolExecutionContext
    ) -> ToolResult:
        user = context.request.user_id
        if (context.activity.user_id, context.activity.activity_id) != (
            user,
            context.request.activity_id,
        ):
            raise ToolDispatchError(
                "activity_scope_mismatch", "현재 활동의 사용자 범위를 확인해 주세요."
            )
        activity = args.activity_id or (
            context.request.activity_id if args.action == "history" else None
        )
        request = str(args.request_id) if args.request_id else None
        cursor = (
            _decode_cursor(
                args.cursor,
                action=args.action,
                user_id=user,
                activity_id=activity,
                request_id=request,
            )
            if args.cursor
            else {}
        )
        if args.action == "history":
            try:
                when = datetime.fromisoformat(cursor["at"]) if cursor else None
                if cursor and not isinstance(cursor["id"], str):
                    raise ValueError
                before = UUID(cursor["id"]) if cursor else None
                if when is not None and when.utcoffset() is None:
                    raise ValueError
            except (ValueError, KeyError, TypeError):
                raise ToolDispatchError(
                    "invalid_cursor", "이력 이어 읽기 정보를 확인해 주세요."
                ) from None
            query = """SELECT request_id, block_id, created_at, result->>'previous_version' AS previous_version,
                          result->>'map_version' AS map_version,
                          jsonb_array_length(CASE WHEN jsonb_typeof(result->'applied')='array'
                              THEN result->'applied' ELSE '[]'::jsonb END) AS applied_count,
                          result
                     FROM ai_commit_request WHERE user_id=$1 AND block_id=$2
                      AND ($3::timestamptz IS NULL OR (created_at, request_id)<($3,$4::uuid))
                     ORDER BY created_at DESC, request_id DESC LIMIT $5"""
            scope = (int(user), int(activity), when, before)
            count_limit = args.limit + 1 + LEDGER_ROWS
            rows = await self._pool.fetch(query, *scope, count_limit)
            if not cursor and len(rows) == count_limit and is_today(rows[-1]["created_at"]):
                # 오늘 저장이 더 남았으면 요약에서 빠지지 않게 다시 넉넉히 읽는다.
                count_limit = TODAY_ROWS + LEDGER_ROWS
                rows = await self._pool.fetch(query, *scope, count_limit)
            place = await read_activity_place(self._pool, user, str(activity))
            saves = read_changes(rows, str(activity), place)
            blocks = await self._pool.fetch(
                """WITH RECURSIVE tree AS (
                        SELECT id, content, placeholder, 0 AS depth FROM block
                         WHERE user_id=$1 AND id=$2
                        UNION ALL
                        SELECT b.id, b.content, b.placeholder, t.depth+1
                          FROM block b JOIN tree t ON b.parent_id=t.id
                         WHERE b.user_id=$1 AND t.depth<3
                    ) SELECT content, placeholder FROM tree""",
                int(user),
                int(activity),
            )
            present = {block["content"] for block in blocks if block["content"]}
            # 아직 채우지 않은 칸은 저장 기록에 작성 안내 문구로 남아 경험 이름처럼 보인다.
            blanks = {block["placeholder"] for block in blocks if not block["content"]}
            entries = [
                {
                    "request_id": str(row["request_id"]),
                    "activity_id": str(row["block_id"]),
                    "created_at": row["created_at"].isoformat(),
                    "saved_at_kst": row["created_at"].astimezone(KST).strftime("%Y-%m-%d %H:%M"),
                    "previous_version": row["previous_version"],
                    "map_version": row["map_version"],
                    "applied_count": row["applied_count"],
                    "changes": [
                        describe(change, str(activity), present) for change in save[:CHANGE_LIMIT]
                    ],
                    "deleted_block_ids": [c.block_id for c in save if c.action == "delete"],
                }
                for row, save in zip(rows[: args.limit], saves, strict=False)
            ]
            # 이어 읽는 중이면 첫 결과에서 이미 준 요약을 되풀이하지 않는다.
            today = {}
            if not cursor:
                today = summarize(
                    [s for r, s in zip(rows, saves, strict=True) if is_today(r["created_at"])],
                    str(activity),
                    blanks,
                    present,
                )

            unread = len(rows) == count_limit and is_today(rows[-1]["created_at"])
            lines = sum(map(len, today.values()))

            def build(count, shown=None):
                has_more = len(rows) > count
                summary = today
                if shown is not None:
                    edited = today["edited"][:shown]
                    summary = {"edited": edited, "added": today["added"][: shown - len(edited)]}
                partial = bool(today) and (unread or shown is not None)
                last = rows[count - 1] if count else None
                next_cursor = (
                    _cursor(
                        {
                            "action": "history",
                            "user": user,
                            "activity": activity,
                            "request": None,
                            "at": last["created_at"].isoformat(),
                            "id": str(last["request_id"]),
                        }
                    )
                    if has_more and last
                    else None
                )
                return ToolResult(
                    data={
                        "status": "ok",
                        "activity_id": activity,
                        **(
                            {"latest": entries[0]["changes"], "today": summary}
                            if today and entries
                            else {}
                        ),
                        **({"today_partial": True} if partial else {}),
                        "items": entries[:count],
                        "has_more": has_more,
                        "next_cursor": next_cursor,
                        "notice": "활동 ID가 기록된 과거 저장 이력입니다. 오래된 형식의 기록은 빠질 수 있으며 현재 맵 상태나 되돌리기 가능 여부가 아닙니다. "
                        "items는 최신순이며 실제로 저장된 것만 있습니다. 방금 바꾼 것을 물으면 latest만 답하고 그 앞의 변경이나 저장되지 않은 "
                        "요청은 섞지 마세요. 오늘 바뀐 것을 물으면 today.edited를 하나도 빠뜨리지 말고 답하고, today.added는 "
                        "'○○ 경험을 새로 정리했어요'처럼 한 문장으로 답하세요. 이미 삭제한 문장을 되살려 달라고 한 경우에만 묻지 말고 "
                        "block_edit restore를 target_id=그 항목의 deleted_block_ids 값으로 호출하세요. 수정·이동·추가를 되돌려 "
                        "달라고 하면 되돌리기 버튼을 안내하세요. 버튼은 items[0] 한 건만 되돌립니다."
                        + (
                            " today에 오늘 바뀐 것이 다 들어가지 않았습니다. 전부라고 말하지 말고 일부라고 알려 주세요. "
                            "next_cursor가 있으면 이어 읽을 수 있습니다."
                            if partial
                            else ""
                        ),
                    }
                )

            return self._fit(entries, build, context, lines)
        assert request is not None
        row = await self._pool.fetchrow(
            "SELECT request_id, block_id, created_at, result FROM ai_commit_request WHERE user_id=$1 AND request_id=$2 AND ($3::bigint IS NULL OR block_id=$3)",
            int(user),
            UUID(request),
            int(activity) if activity is not None else None,
        )
        if row is None:
            return ToolResult(
                data={
                    "status": "not_found",
                    "notice": "조회 가능한 저장 결과가 없습니다. 저장되지 않았다고 단정할 수는 없습니다.",
                }
            )
        try:
            offset = cursor.get("offset", 0)
            if not isinstance(offset, int) or isinstance(offset, bool) or offset < 0:
                raise ValueError
            raw = json.loads(row["result"]) if isinstance(row["result"], str) else row["result"]
            result = _to_commit_result(raw, request)
            if offset > len(result.applied):
                raise ValueError
        except (ValueError, TypeError, KeyError, MainServerError):
            raise ToolDispatchError(
                "invalid_result", "저장 결과 또는 이어 읽기 정보를 확인하지 못했습니다."
            ) from None
        items = [
            item.model_dump(mode="json", exclude_none=True)
            for item in result.applied[offset : offset + args.limit]
        ]

        def build(count):
            end = offset + count
            more = end < len(result.applied)
            next_cursor = (
                _cursor(
                    {
                        "action": "read_result",
                        "user": user,
                        "activity": activity,
                        "request": request,
                        "offset": end,
                    }
                )
                if more and count
                else None
            )
            return ToolResult(
                data={
                    "status": "ok",
                    "request_id": request,
                    "activity_id": result.activity_id,
                    "created_at": row["created_at"].isoformat(),
                    "previous_version": result.previous_version,
                    "map_version": result.map_version,
                    "previous_activity_version": result.previous_activity_version,
                    "activity_version": result.activity_version,
                    "applied": items[:count],
                    "has_more": more,
                    "next_cursor": next_cursor,
                    "notice": "저장 당시의 결과입니다. 현재 맵 상태나 되돌리기 가능 여부는 별도 확인이 필요합니다.",
                }
            )

        return self._fit(items, build, context)

    @staticmethod
    def _fit(items: list, build, context: ToolExecutionContext, lines: int = 0) -> ToolResult:
        """공간이 모자라면 항목부터 줄이고, 그래도 넘치면 오늘 요약(lines줄)을 줄인다."""
        count = len(items)
        result = build(count)
        while count > 1 and context.fits is not None and not context.fits(result, 0.1):
            count = max(1, count // 2)
            result = build(count)
        while lines > 0 and context.fits is not None and not context.fits(result, 0.1):
            lines //= 2
            result = build(count, lines)
        if context.fits is not None and not context.fits(result, 0.1):
            raise ToolDispatchError(
                "context_full",
                "저장 결과를 표시할 공간이 부족합니다. 새 대화에서 다시 확인해 주세요.",
            )
        return result


def build_map_change_lookup(pool: asyncpg.Pool | asyncpg.Connection) -> MapChangeLookup:
    return MapChangeLookup(pool)
