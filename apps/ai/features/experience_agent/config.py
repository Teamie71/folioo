"""프로그램 설명: 경험정리 에이전트 설정

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | 기존 설정 이관 [FO-246] |
| 2026.12.17 | 최진혁 | 메인 기본 모델 GPT-4.1 mini·Context 설정과 임의 호출/시간 제한 제거 [FO-247] |
| 2026.12.18 | 최진혁 | 기본 Context 예산 128,000으로 상향(첨부 원문 읽기) [FO-248] |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-245: 옛 데모·엔진·업로드 및 요청 기록의 30일 삭제 설정 제거 |

이관 원본: experience_map/config.py (작성 정보 미확인).

## 상세 설명

환경변수는 API 명세 8절을 따른다. DB 연결(`DATABASE_URL`·`CHECKPOINT_DATABASE_URL`)은
`common/db`·`common/checkpointer`가 소유하므로 여기서 다루지 않는다.

**서버 간 인증 키는 방향마다 다르다** (명세 2-1).

| 방향 | 변수 | 누가 쓰나 |
| --- | --- | --- |
| 메인 → AI | `AI_SERVICE_API_KEY` | `app/middleware/auth.py` 가 검증 |
| AI → 메인 | `MAIN_BACKEND_API_KEY` | `common/http_client` 가 헤더에 실음 |

여기 있는 두 키 값은 **HTTP 호출에 쓰이지 않는다.** 티켓 서명 키가 둘 중 어느
쪽과도 겹치지 않는지 확인하는 용도뿐이다 (`ticket_secret_is_distinct`).
아웃바운드 헤더는 `common/http_client` 가 직접 환경변수를 읽어 붙인다.
"""

import logging
import os
from functools import lru_cache
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

# 한도 기본값의 출처는 auth의 limiter 하나로 둔다. auth는 이 모듈을 import 하지
# 않으므로 순환하지 않는다.
from features.experience_agent.api.auth import DEFAULT_MAX_REQUESTS

logger = logging.getLogger(__name__)

# ===== 블록 제약 (API 명세 4-2) =====
MAX_CONTENT_LENGTH = 500
MIN_CONTENT_LENGTH = 1
MAX_BLOCK_LEVEL = 5

# ===== 실행권·템플릿 캐시 =====
LEASE_RENEW_INTERVAL_SECONDS = 30
"""Repository 실행권 대역·기존 저장 계약의 갱신 주기."""

TEMPLATE_CACHE_TTL_SECONDS = 3600


# HS256 서명 키 최소 길이. RFC 7518 3.2는 해시 출력 길이(32바이트) 이상을 요구한다.
MIN_TICKET_SECRET_BYTES = 32


def _env_int(name: str, default: int) -> int:
    """정수 환경변수 조회 (빈 값·비정수는 기본값으로 대체)"""
    raw = os.getenv(name, "")
    if not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _env_positive_int(name: str, default: int) -> int:
    """1 이상인 정수 환경변수 조회. 그 밖의 값은 기본값으로 되돌린다.

    `_env_int`와 달리 **0과 음수도 거른다.** 둘 다 정수라 파싱은 되지만 한도로
    쓰이면 "모든 요청 차단"이 되어 기능이 통째로 죽는다. 오타 하나로 기능이
    내려가면 안 되므로 기본값으로 되돌리고 경고를 남긴다.

    끄고 싶을 때 쓰는 스위치는 따로 있다 (`EXPERIENCE_MAP_ENABLED=false`).
    """
    raw = os.getenv(name, "")
    if not raw.strip():
        return default

    try:
        value = int(raw)
    except ValueError:
        value = None

    if value is None or value < 1:
        logger.warning(
            "%s 값이 올바르지 않아 기본값 %d 를 사용합니다 (입력=%r)", name, default, raw
        )
        return default
    return value


class ExperienceMapSettings(BaseModel):
    """경험정리 기능 설정"""

    main_backend_url: str | None = Field(None, description="커밋·템플릿 API 호출 대상")
    service_api_key: str | None = Field(
        None, description="인바운드 전용 (메인 → AI). AI_SERVICE_API_KEY"
    )
    main_backend_api_key: str | None = Field(
        None, description="아웃바운드 전용 (AI → 메인). MAIN_BACKEND_API_KEY"
    )
    ticket_secret: str | None = Field(None, description="티켓 HS256 서명 키. 위 두 키와 모두 별도")
    retry_ttl_seconds: int = Field(1800, description="사용자 재시도 허용 시간")
    request_lease_seconds: int = Field(300, description="요청 실행 lease")
    rate_limit_per_minute: int = Field(
        DEFAULT_MAX_REQUESTS, description="티켓 sub 단위 분당 요청 수"
    )

    enabled: bool = Field(False, description="기능 노출 여부 (EXPERIENCE_MAP_ENABLED)")

    @property
    def ticket_secret_is_distinct(self) -> bool:
        """티켓 서명 키가 **양방향 API 키 어느 쪽과도** 겹치지 않는지 여부

        티켓은 프론트가 직접 들고 다닌다. 서명 키가 서버 간 API 키와 같으면
        둘 중 하나만 새어도 임의 사용자의 세션 티켓을 위조할 수 있다.
        """
        if not self.ticket_secret:
            return True
        return self.ticket_secret not in {
            key for key in (self.service_api_key, self.main_backend_api_key) if key
        }

    @property
    def ticket_secret_is_strong(self) -> bool:
        """티켓 서명 키가 HS256 최소 길이를 만족하는지 여부

        짧은 키는 HMAC 강도를 떨어뜨린다. 티켓이 위조되면 임의 사용자의 세션에
        접근할 수 있으므로 운영 배포 전에 확인해야 한다.
        """
        if not self.ticket_secret:
            return False
        return len(self.ticket_secret.encode("utf-8")) >= MIN_TICKET_SECRET_BYTES


def load_settings() -> ExperienceMapSettings:
    """환경변수에서 설정을 읽는다."""
    return ExperienceMapSettings(
        main_backend_url=os.getenv("MAIN_BACKEND_URL") or None,
        service_api_key=os.getenv("AI_SERVICE_API_KEY") or None,
        main_backend_api_key=os.getenv("MAIN_BACKEND_API_KEY") or None,
        ticket_secret=os.getenv("EXPMAP_TICKET_SECRET") or None,
        retry_ttl_seconds=_env_int("EXPMAP_RETRY_TTL_SECONDS", 1800),
        request_lease_seconds=_env_int("EXPMAP_REQUEST_LEASE_SECONDS", 300),
        rate_limit_per_minute=_env_positive_int(
            "EXPMAP_RATE_LIMIT_PER_MINUTE", DEFAULT_MAX_REQUESTS
        ),
        enabled=os.getenv("EXPERIENCE_MAP_ENABLED", "").strip().lower() in {"1", "true", "yes"},
    )


@lru_cache(maxsize=1)
def get_settings() -> ExperienceMapSettings:
    """설정 싱글톤 반환"""
    return load_settings()


def reset_settings() -> None:
    """설정 캐시 초기화 (테스트용)"""
    get_settings.cache_clear()


DEFAULT_CONTEXT_TOKENS = 128_000


class AgentExecutionSettings(BaseModel):
    """모델·Context 설정. 요청의 호출 횟수와 전체 실행 시간은 제한하지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    model: str = Field(default="openai/gpt-4.1-mini", min_length=1)
    # 기본 계산기는 UTF-8 바이트로 보수적으로 세므로 한국어 원문 약 4만 자 분량이다.
    # GPT-4.1 mini의 실제 Context보다 충분히 작게 두어 비용을 제한한다.
    context_tokens: int = Field(default=DEFAULT_CONTEXT_TOKENS, ge=1, strict=True)
    output_tokens: int = Field(default=4096, ge=1, strict=True)

    @model_validator(mode="after")
    def require_input_room(self) -> Self:
        """출력 예약량이 전체 Context 예산보다 작은지 검사한다."""
        if self.output_tokens >= self.context_tokens:
            raise ValueError("출력 예약량은 전체 Context 예산보다 작아야 합니다.")
        return self


def load_execution_settings() -> AgentExecutionSettings:
    """모델·Context 환경변수를 읽으며 인증 키·DB 연결값은 포함하지 않는다."""
    return AgentExecutionSettings(
        model=os.getenv("EXPMAP_AGENT_MODEL")
        or os.getenv("LLM_MODEL_NAME")
        or "openai/gpt-4.1-mini",
        **{
            name: _env_positive_int(env, default)
            for name, env, default in (
                ("context_tokens", "EXPMAP_AGENT_CONTEXT_TOKENS", DEFAULT_CONTEXT_TOKENS),
                ("output_tokens", "EXPMAP_AGENT_OUTPUT_TOKENS", 4096),
            )
        },
    )
