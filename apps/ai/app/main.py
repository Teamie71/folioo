"""프로그램 설명: FastAPI 애플리케이션 설정

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.30 | 최진혁 | 시간이 지난 경험 선택의 자동 정리 시작·종료 연결 [FO-281] |
| 2026.12.23 | 최진혁 | 카카오 요청 이어받기 시작·종료 연결 [FO-258] |
| 2026.12.16 | 최진혁 | 인증·저장소 초기화 연결 이관 [FO-246] |
| 2026.12.15 | 최진혁 | 인증·저장소 초기화 연결 이관 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 옛 테스트 화면·메모리 실행기 등록 및 기존 카카오 복구 루프 제거 |
"""

import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi

from app.api import router as api_router
from app.middleware.auth import (
    DOCS_EXEMPT_PATHS,
    PUBLIC_EXEMPT_PATHS,
    ApiKeyAuthMiddleware,
    is_ticket_auth_path,
)
from app.middleware.experience_map_ticket import ExperienceMapTicketMiddleware
from common.checkpointer.factory import get_checkpointer, setup_checkpointer
from common.db.connection import get_pool_status
from common.logging import setup_logging
from features.experience_agent.api.auth import SlidingWindowRateLimiter
from features.experience_agent.config import get_settings as get_experience_map_settings

# ===== 로깅 초기화 (uvicorn보다 먼저 설정) =====
setup_logging()

APP_VERSION = "0.1.0"
OPENAPI_API_KEY_SCHEME_NAME = "ApiKeyAuth"
OPENAPI_TICKET_SCHEME_NAME = "TicketAuth"
OPENAPI_HTTP_METHODS = {
    "get",
    "put",
    "post",
    "delete",
    "options",
    "head",
    "patch",
    "trace",
}


def _attach_api_key_security(schema: dict[str, Any]) -> dict[str, Any]:
    """OpenAPI 스키마에 경로별 인증 방식을 반영한다.

    경험정리의 프론트 직결 경로는 `X-API-Key`가 아니라 티켓(Bearer)으로 인증한다.
    판정은 미들웨어와 같은 `is_ticket_auth_path()`를 사용해 문서와 실제 동작을 맞춘다.
    """
    components = schema.setdefault("components", {})
    security_schemes = components.setdefault("securitySchemes", {})
    security_schemes[OPENAPI_API_KEY_SCHEME_NAME] = {
        "type": "apiKey",
        "in": "header",
        "name": "X-API-Key",
    }
    security_schemes[OPENAPI_TICKET_SCHEME_NAME] = {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "경험정리 프론트 직결용 세션 티켓입니다.",
    }

    for path, path_item in schema.get("paths", {}).items():
        if path in PUBLIC_EXEMPT_PATHS or path in DOCS_EXEMPT_PATHS:
            continue

        scheme_name = (
            OPENAPI_TICKET_SCHEME_NAME if is_ticket_auth_path(path) else OPENAPI_API_KEY_SCHEME_NAME
        )
        for method, operation in path_item.items():
            if method not in OPENAPI_HTTP_METHODS:
                continue
            operation["security"] = [{scheme_name: []}]

    return schema


def _load_allowed_origins() -> list[str]:
    """환경변수 기반 CORS 허용 오리진 목록 반환"""
    default_origin = "http://localhost:3000"
    raw_origins = os.getenv("ALLOWED_ORIGINS", default_origin)
    parsed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
    return parsed_origins or [default_origin]


def _get_checkpointer_status() -> str:
    """Checkpointer 연결 상태 문자열 반환"""
    try:
        get_checkpointer()
        return "connected"
    except RuntimeError:
        return "disconnected"


def _get_experience_map_db_status() -> str:
    """경험 맵 DB 커넥션 풀 상태 문자열 반환"""
    return get_pool_status()


def _get_ticket_secret() -> str:
    """경험정리 티켓 HS256 서명 키 반환

    `AI_SERVICE_API_KEY`와 별도 키다. 두 키의 회전 주기가 다르고, API 키가 유출되면
    티켓 위조까지 가능해진다.
    """
    return os.getenv("EXPMAP_TICKET_SECRET", "")


def _get_api_key_status() -> str:
    """서비스 간 API Key 설정 상태 문자열 반환"""
    return "configured" if os.getenv("AI_SERVICE_API_KEY", "") else "missing"


def _get_main_server_status() -> str:
    """메인 서버 클라이언트 연결 상태 문자열 반환"""
    try:
        from common.http_client import get_http_client

        get_http_client()
        return "connected"
    except RuntimeError:
        return "disconnected"


def get_health() -> dict[str, str]:
    """헬스체크 응답 생성"""
    api_key_status = _get_api_key_status()
    status = "ok" if api_key_status == "configured" else "unhealthy"

    return {
        "status": status,
        "version": APP_VERSION,
        "checkpointer": _get_checkpointer_status(),
        "experience_map_db": _get_experience_map_db_status(),
        "main_server": _get_main_server_status(),
        "api_key": api_key_status,
    }


def _start_kakao():
    """카카오 설정과 DB가 준비됐을 때만 끝내지 못한 요청의 이어받기를 시작한다."""
    from features.experience_agent.channels.kakao import get_kakao_service
    from features.experience_agent.channels.kakao.config import get_web_experience_url

    service = get_kakao_service()
    try:
        get_web_experience_url()
        _ = service.store
    except (ValueError, RuntimeError):
        return None
    service.start()
    return service


def _start_expired_selections():
    """경험 맵을 쓰고 DB가 준비됐을 때만 시간이 지난 경험 선택의 자동 정리를 시작한다."""
    from features.experience_agent.api.expired_selections import ExpiredSelectionWorker
    from features.experience_agent.api.service import get_service

    if not get_experience_map_settings().enabled:
        return None
    service = get_service()
    try:
        _ = service.repository
    except RuntimeError:
        return None
    worker = ExpiredSelectionWorker(service)
    worker.start()
    return worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    애플리케이션 생명주기 관리

    - 시작 시: 리소스 초기화 (경험 맵 DB 풀, Checkpointer, httpx 클라이언트)
    - 종료 시: 리소스 정리
    """

    import logging

    from common.clients.correction_client import (
        init_correction_client,
        reset_correction_client,
    )
    from common.clients.portfolio_client import (
        init_portfolio_client,
        reset_portfolio_client,
    )
    from common.db.connection import close_pool, create_pool
    from common.http_client import close_http_client, get_http_client
    from features.experience_agent.storage import (
        init_repository as init_experience_map_repository,
    )
    from features.experience_agent.storage import set_repository as set_experience_map_repository

    logger = logging.getLogger(__name__)

    # ===== 경험 맵 DB 커넥션 풀과 Repository 초기화 =====
    # checkpoint DB와 분리된 풀이다. 미설정이어도 기동은 막지 않고 /health로 드러낸다.
    try:
        pool = await create_pool()
        init_experience_map_repository(pool)
        logger.info("경험 맵 DB 커넥션 풀 초기화 완료")
        if get_experience_map_settings().enabled:
            from features.experience_agent.storage.kakao import init_store as init_kakao_store

            init_kakao_store(pool)
    except ValueError:
        logger.warning("DATABASE_URL이 설정되지 않음 - 경험 맵 DB 비활성화")
    except Exception:
        logger.exception("경험 맵 DB 커넥션 풀 초기화 실패")

    try:
        get_http_client()
        logger.info("메인 서버 HTTP 클라이언트 초기화 완료")
    except RuntimeError:
        logger.warning("메인 서버 HTTP 클라이언트 초기화 건너뜀 (환경변수 미설정)")
    except Exception:
        logger.exception("메인 서버 HTTP 클라이언트 초기화 실패")

    # ===== 메인 서버 httpx 클라이언트 초기화 =====
    correction_client = None
    portfolio_client = None
    main_backend_url = os.getenv("MAIN_BACKEND_URL")

    if main_backend_url:
        try:
            correction_client = init_correction_client()
            portfolio_client = init_portfolio_client()
            logger.info("메인 서버 httpx 클라이언트 초기화 완료")
        except Exception:
            logger.exception("메인 서버 httpx 클라이언트 초기화 실패 - 첨삭 서비스 비활성화")
            if correction_client is not None:
                await correction_client.close()
            reset_correction_client()
            reset_portfolio_client()
            correction_client = None
            portfolio_client = None
    else:
        logger.warning("MAIN_BACKEND_URL이 설정되지 않음 - 첨삭 서비스 비활성화")

    # ===== Checkpointer 초기화 =====
    try:
        async with setup_checkpointer():
            kakao = _start_kakao()
            expired_selections = _start_expired_selections()
            try:
                yield
            finally:
                # DB·HTTP 연결을 닫기 전에 멈춰 실행권을 돌려놓는다.
                if expired_selections is not None:
                    await expired_selections.shutdown()
                if kakao is not None:
                    await kakao.shutdown()
    finally:
        # ===== 종료 시: 리소스 정리 (예외 발생 시에도 실행) =====
        try:
            await close_http_client()
            logger.info("HTTP 클라이언트 정리 완료")
        except Exception:
            logger.exception("HTTP 클라이언트 정리 실패")

        if correction_client:
            try:
                await correction_client.close()
            except Exception:
                logger.exception("첨삭 클라이언트 정리 실패")
        if portfolio_client:
            try:
                await portfolio_client.close()
            except Exception:
                logger.exception("포트폴리오 클라이언트 정리 실패")

        try:
            from features.experience_agent.storage.kakao import set_store as set_kakao_store

            set_kakao_store(None)
            # 풀이 닫힌 뒤 Repository 가 남아 있으면 죽은 커넥션을 쓰게 된다.
            set_experience_map_repository(None)
            await close_pool()
        except Exception:
            logger.exception("경험 맵 DB 커넥션 풀 정리 실패")


def create_app() -> FastAPI:
    """FastAPI 애플리케이션 생성"""

    app = FastAPI(
        title="Folioo AI",
        description="경험맵 정리와 포트폴리오 첨삭·PDF 추출 API",
        version=APP_VERSION,
        lifespan=lifespan,
    )

    app.add_middleware(ApiKeyAuthMiddleware)
    # 경험정리 프론트 직결 경로는 티켓으로 인증한다. ApiKeyAuthMiddleware보다 바깥에 두어
    # 티켓 검증 실패가 X-API-Key 검사보다 먼저 응답되게 한다.
    app.add_middleware(
        ExperienceMapTicketMiddleware,
        secret_provider=_get_ticket_secret,
        # limiter 는 호출 이력을 들고 있어 앱당 하나여야 한다. 서명 키와 달리
        # 요청마다 새로 만들면 카운트가 초기화돼 제한이 걸리지 않는다.
        rate_limiter=SlidingWindowRateLimiter(
            max_requests=get_experience_map_settings().rate_limit_per_minute
        ),
    )
    # CORS 미들웨어를 나중에 등록해 preflight(OPTIONS)를 우선 처리한다.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_load_allowed_origins(),
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get(
        "/health",
        response_model=dict[str, str],
        status_code=200,
        summary="헬스체크",
        description="서버 상태, 버전, checkpointer/메인 서버 연결 상태를 반환합니다.",
    )
    def health() -> dict[str, str]:
        return get_health()

    # 라우터 등록
    app.include_router(api_router)
    if get_experience_map_settings().enabled:
        # 메인 서버는 현재 세션 생성만 루트 `/sessions`로 호출한다. 정식 API 경로는
        # 유지하면서 동일 핸들러를 별칭으로 노출해 서버 배포와 독립적으로 호환한다.
        from app.api.v1.experience_map import compatibility_router

        app.include_router(compatibility_router)

        from app.api.v1.kakao import kakao_router

        app.include_router(kakao_router)

    def custom_openapi() -> dict[str, Any]:
        """Swagger UI에서 `X-API-Key` 입력을 위한 OpenAPI 스키마 생성."""
        if app.openapi_schema:
            return app.openapi_schema

        schema = get_openapi(
            title=app.title,
            version=app.version,
            description=app.description,
            routes=app.routes,
        )
        app.openapi_schema = _attach_api_key_security(schema)
        return app.openapi_schema

    app.openapi = custom_openapi

    return app


# 애플리케이션 인스턴스
app = create_app()
