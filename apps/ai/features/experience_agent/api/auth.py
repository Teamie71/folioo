"""프로그램 설명: 경험정리 인증·접근 보호

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | 티켓 인증·분당 요청 보호 이관 [FO-246] |
| 2026.12.21 | 최진혁 | 턴 티켓의 첨부 ID 목록(aids) 검증 [FO-252] |

## 역할

기존 티켓 검증과 분당 요청 보호를 이관했다.
서명·만료·세션 일치·scope/rid 형식을 검증한다. 사용자·활동의 실제 소속 확인은
미들웨어·API·저장소가 담당하고, 인증값의 도구 주입은 실행 계층에서 구현한다.

## 구현 상태

기존 미들웨어·서버 초기화가 이 모듈을 사용한다. 인증 규칙과 분당 제한은 유지한다.
일일 횟수 제한은 추가하지 않는다. 메인 에이전트 실행은 아직 구현하지 않았다.


## 이관 출처

기존 experience_map/ticket.py·rate_limit.py의 작성자·최초 작성일은 미확인이다.
아래 검증·제한 동작과 운영 제약을 유지한다.

경험정리 티켓 검증

프론트가 AI 서버 SSE에 직결하므로 세션 단위 단기 자격증명이 필요하다.
메인 서버가 로그인 인증 뒤 HS256으로 서명하고, AI 서버는 검증만 한다.

검증은 **세 단계를 순서대로** 밟는다 (API 명세 2-1).

```text
① 서명       → ticket_invalid
② 만료       → ticket_expired
③ sid == path session_id → session_forbidden
```

세 번째가 세션 탈취를 막는다. 서명이 유효한 티켓이라도 다른 사람의 `session_id`
경로에는 쓸 수 없다.

서명 키는 `EXPMAP_TICKET_SECRET`이며 **`AI_SERVICE_API_KEY`를 재사용하지 않는다.**
두 키의 회전 주기가 다르고, API 키가 유출되면 티켓 위조까지 가능해진다.


경험정리 rate limit

티켓 `sub`(사용자) 단위로 제한한다. 티켓 발급 자체의 제한은 메인 서버 책임이다
(API 명세 2-1).

**프로세스 메모리 기반이라 worker마다 따로 센다.** worker가 N개면 실질 한도는
N배가 된다. 남용을 완전히 막는 장치가 아니라 한 사용자가 실수로 폭주하는 것을
막는 수준이며, 엄밀한 제한이 필요해지면 Redis 등 공유 저장소로 옮긴다.

"""

import logging
import time
from collections import deque
from typing import Literal
from uuid import UUID

import jwt
from pydantic import BaseModel, Field, model_validator

from features.experience_agent.errors import (
    SessionForbiddenError,
    TicketExpiredError,
    TicketInvalidError,
)

logger = logging.getLogger(__name__)

ALGORITHM = "HS256"
BEARER_PREFIX = "bearer "

TicketScope = Literal["turn", "read"]


class TicketPayload(BaseModel):
    """티켓 payload (API 명세 2-1, 메인 서버 2026-09-27 티켓 변경 반영)

    `bid`(활동 block ID)는 메인 서버 변경사항(2026-09-20)으로 추가됐다 —
    세션이 활동 단위로 분리되면서, 그 세션이 어느 활동에 묶였는지를 티켓
    자체에도 싣는다.

    `scope`·`rid`는 2026-09-27 변경으로 추가됐다. `scope="turn"`인 턴
    티켓만 `rid`(request_id)를 싣고, 이 티켓만 새 턴을 실행할 수 있다.
    `scope="read"`인 조회용 티켓은 `rid`가 없고 조회 전용이다 — 클라이언트가
    body로 보내는 request_id는 더 이상 신뢰하지 않고, 턴 실행 시 항상 이
    `rid`를 request_id로 쓴다(스푸핑 방지 + 재처리 판단을 티켓 발급자인
    메인 서버가 통제한다).
    """

    sub: str = Field(..., description="사용자 ID (십진 문자열)")
    sid: str = Field(..., description="세션 UUID")
    bid: str = Field(..., description="세션이 묶인 활동 block ID (십진 문자열)")
    scope: TicketScope = Field(..., description="turn(턴 실행) 또는 read(조회 전용)")
    rid: str | None = Field(None, description="scope=turn일 때만 있는 request_id")
    aids: list[UUID] | None = Field(
        None,
        max_length=5,
        description="이번 턴의 첨부 ID. 사용자가 첨부한 순서. 첨부가 없으면 claim이 없다",
    )
    iat: int = Field(..., description="발급 시각")
    exp: int = Field(..., description="만료 시각")

    @model_validator(mode="after")
    def _check_rid_matches_scope(self) -> "TicketPayload":
        if self.scope == "turn" and not self.rid:
            raise ValueError("scope=turn 티켓에는 rid가 있어야 합니다.")
        if self.scope == "read" and self.rid:
            raise ValueError("scope=read 티켓에는 rid가 있으면 안 됩니다.")
        if self.aids is not None and (
            self.scope != "turn" or len(set(self.aids)) != len(self.aids)
        ):
            raise ValueError("첨부 ID는 턴 티켓에만 중복 없이 담을 수 있습니다.")
        return self


def extract_bearer_token(authorization: str | None) -> str:
    """`Authorization: Bearer {ticket}` 헤더에서 토큰을 꺼낸다.

    Raises:
        TicketInvalidError: 헤더가 없거나 Bearer 형식이 아닌 경우
    """
    if not authorization:
        raise TicketInvalidError("인증 헤더가 없습니다.")

    if not authorization.lower().startswith(BEARER_PREFIX):
        raise TicketInvalidError("Bearer 형식이 아닙니다.")

    token = authorization[len(BEARER_PREFIX) :].strip()
    if not token:
        raise TicketInvalidError("티켓이 비어 있습니다.")
    return token


def verify_ticket(token: str, secret: str, session_id: str) -> TicketPayload:
    """티켓을 검증하고 payload를 반환한다.

    Args:
        token: Bearer 토큰
        secret: `EXPMAP_TICKET_SECRET`
        session_id: 요청 경로의 `{session_id}`

    Returns:
        TicketPayload: 검증된 payload. `sub`를 user_id로 신뢰할 수 있다

    Raises:
        TicketInvalidError: 서명 불일치 또는 payload 형식 오류
        TicketExpiredError: 만료
        SessionForbiddenError: `sid`가 경로 `session_id`와 다름
    """
    try:
        # PyJWT가 서명 검증과 exp 검사를 상수 시간 비교(hmac.compare_digest)로 수행한다.
        claims = jwt.decode(token, secret, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise TicketExpiredError() from exc
    except jwt.InvalidTokenError as exc:
        # 서명 불일치·알고리즘 위조·형식 오류를 한 코드로 묶는다.
        # 어느 쪽인지 알려주면 공격자에게 단서가 된다.
        raise TicketInvalidError() from exc

    try:
        payload = TicketPayload(**claims)
    except Exception as exc:
        raise TicketInvalidError("티켓 payload 형식이 올바르지 않습니다.") from exc

    if payload.sid != session_id:
        logger.warning("티켓 sid 불일치 (sub=%s)", payload.sub)
        raise SessionForbiddenError()

    return payload


DEFAULT_MAX_REQUESTS = 20
DEFAULT_WINDOW_SECONDS = 60


class SlidingWindowRateLimiter:
    """사용자별 sliding window 제한기"""

    def __init__(
        self,
        max_requests: int = DEFAULT_MAX_REQUESTS,
        window_seconds: int = DEFAULT_WINDOW_SECONDS,
    ) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}

    def check(self, key: str, *, now: float | None = None) -> int | None:
        """요청을 기록하고 초과 여부를 판정한다.

        Args:
            key: 티켓 `sub`
            now: 현재 시각 (테스트용)

        Returns:
            int | None: 한도 내면 None, 초과하면 재시도까지 남은 초
        """
        current = time.monotonic() if now is None else now
        window = self._hits.setdefault(key, deque())

        cutoff = current - self._window_seconds
        while window and window[0] <= cutoff:
            window.popleft()

        if len(window) >= self._max_requests:
            # 가장 오래된 기록이 창을 벗어나야 한 자리가 난다.
            retry_after = window[0] + self._window_seconds - current
            return max(1, int(retry_after) + 1)

        window.append(current)
        return None

    def reset(self, key: str | None = None) -> None:
        """기록 초기화 (테스트용)"""
        if key is None:
            self._hits.clear()
        else:
            self._hits.pop(key, None)
