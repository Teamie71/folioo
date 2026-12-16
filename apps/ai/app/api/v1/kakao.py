"""프로그램 설명: 카카오 상태 조회 및 신규 실행 불가 응답 API

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-5: 카카오 API·저장소 초기화 참조를 신규 패키지로 전환 |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

카카오톡 대화 턴 API (메인 서버 → AI 서버, `X-API-Key` 인증)

경로는 메인 서버와 맞춘 루트 경로다. 세션 생성의 호환 경로(`/sessions`)와 같은 방식으로
`/api/v1` 접두사 없이 등록한다.

"""

import logging
import uuid

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from features.experience_agent.channels.kakao import get_kakao_service
from features.experience_agent.channels.kakao.schemas import (
    KakaoTurnAcceptedResponse,
    KakaoTurnRequest,
    KakaoTurnStatusResponse,
)
from features.experience_agent.errors import ExperienceMapError, RequestNotFoundError

logger = logging.getLogger(__name__)

kakao_router = APIRouter(tags=["kakao"])


def _error_response(exc: ExperienceMapError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content=exc.to_response().model_dump())


@kakao_router.post(
    "/sessions/{session_id}/kakao/turns",
    response_model=KakaoTurnAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="카카오 턴 접수",
    responses={503: {"description": "경험정리 엔진 재개발 중. 작업 미접수"}},
    description=(
        "기존 요청 계약을 유지합니다. 엔진 재개발 중에는 접수하지 않고 503 JSON을 반환합니다."
    ),
)
async def accept_kakao_turn(session_id: str, payload: KakaoTurnRequest):
    try:
        uuid.UUID(session_id)
    except ValueError:
        return _error_response(RequestNotFoundError("세션을 찾을 수 없습니다."))

    try:
        row = await get_kakao_service().accept(session_id, payload)
    except ExperienceMapError as exc:
        return _error_response(exc)
    return KakaoTurnAcceptedResponse(request_id=row.request_id, state=row.state)  # type: ignore[arg-type]


@kakao_router.get(
    "/kakao/turns/{request_id}",
    response_model=KakaoTurnStatusResponse,
    summary="카카오 턴 상태 조회",
    description=(
        "접수·실행 여부와 정리할 결과를 확인합니다. 메인 서버 CommonResponse 래퍼 없이 "
        "최상위 JSON을 반환하며, 기록이 없으면 404입니다."
    ),
)
async def get_kakao_turn(request_id: str, user_id: str):
    try:
        uuid.UUID(request_id)
    except ValueError:
        return _error_response(RequestNotFoundError())

    result = await get_kakao_service().get_status(request_id, user_id)
    if result is None:
        return _error_response(RequestNotFoundError())
    return result
