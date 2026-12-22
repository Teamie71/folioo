"""프로그램 설명: 경험정리 조회·채팅·경험 선택 제출 API

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 채팅 스트림 실행 연결(티켓 첨부), 경험 선택 제출 스트림 추가, 재시도는 계속 차단 [FO-252] |
| 2026.12.21 | 최진혁 | 재시도 스트림 실행 연결(티켓 rid의 실패 요청을 다시 실행) [FO-252] |
| 2026.12.16 | 최진혁 | 조회 서비스 연결 이관 [FO-246] |
| 2026.12.15 | 최진혁 | 인증·설정 참조 전환 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

경험정리 API

인증이 경로마다 다릅니다 (API 명세 2-1).

| 경로 | 호출자 | 인증 |
| --- | --- | --- |
| `POST /sessions` | 메인 서버 | `X-API-Key` (`ApiKeyAuthMiddleware`) |
| 나머지 | 프론트 | `Bearer {ticket}` (`ExperienceMapTicketMiddleware`) |

티켓 검증은 미들웨어가 **요청 body 를 읽기 전에** 끝냅니다. 여기서는 검증된
`user_id` 를 scope 에서 꺼내 쓰기만 합니다.

스트림을 열기 전 오류(인증·세션·입력·첨부·같은 요청 ID의 다른 입력)는 JSON으로,
연 뒤의 오류는 `error` 이벤트로 답합니다. 실행은 화면 연결이 끊겨도 끝까지 진행합니다.

"""

import logging

from fastapi import APIRouter, Body, File, Form, Query, Request, UploadFile, status
from fastapi.responses import JSONResponse, Response
from pydantic import ValidationError

from app.api.v1.experience_map_stream import stream_run
from app.schemas.experience_map import (
    ChatStreamRequest,
    CreateSessionRequest,
    CreateSessionResponse,
    ExperienceMapStreamEvent,
    MessagesResponse,
    RequestStateResponse,
    SessionStateResponse,
)
from features.experience_agent.api.service import get_service
from features.experience_agent.errors import (
    ExperienceMapError,
    InvalidRequestError,
    SessionForbiddenError,
    TicketInvalidError,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    parse_selection_submission,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/experience-map", tags=["experience-map"])
compatibility_router = APIRouter(tags=["experience-map"])


class _EventStreamDocResponse(JSONResponse):
    """OpenAPI에 스트림 응답의 media type을 `text/event-stream`으로 적기 위한 표시용 클래스.

    실제 성공 응답은 `StreamingResponse`, 스트림 전 오류는 `JSONResponse`다.
    """

    media_type = "text/event-stream"


_STREAM_RESPONSES = {
    200: {
        "model": ExperienceMapStreamEvent,
        "description": (
            "`text/event-stream`. 각 이벤트의 `event:` 줄은 `type`과 같고, `data:` 줄은 "
            "`ExperienceMapStreamEvent` 중 하나의 JSON입니다. `node_status`는 단계 시작"
            "(`running`, `phrase` 포함)·완료(`completed`)·실패(`failed`)마다 옵니다. "
            "항상 `processing_complete`로 끝나며, 이벤트가 없으면 15초마다 `ping`이 옵니다."
        ),
    },
}

_RETRY_RESPONSES = {
    **_STREAM_RESPONSES,
    409: {"description": "마지막 요청이 아니거나 재시도할 수 없는 실패(`retry_not_allowed`), JSON"},
    410: {"description": "재시도 기간(실패 후 24시간)이 지남(`retry_expired`), JSON"},
}


# ===== 공통 =====


def _ticket_user_id(request: Request) -> str:
    """티켓 미들웨어가 검증한 `user_id`

    미들웨어를 거치지 않았다면 라우터 등록이 잘못된 것이다. 인증 없이 통과시키지
    않는다.
    """
    user_id = request.scope.get("state", {}).get("experience_map_user_id")
    if not user_id:
        logger.error("티켓 검증 없이 경험정리 API 에 도달했습니다: %s", request.url.path)
        raise TicketInvalidError()
    return user_id


def _ticket_request_id(request: Request) -> str:
    """티켓의 `rid`(request_id).

    메인 서버 2026-09-27 변경으로, 턴의 request_id는 클라이언트가 body로
    보낸 값 대신 항상 이 값을 쓴다 — 스푸핑을 막고, 재처리 여부 판단(같은
    rid 재요청 시 새 턴을 안 만드는 것)을 티켓 발급자인 메인 서버가
    통제한다. `scope=turn` 티켓만 여기 도달한다 — 미들웨어가 그 외에는
    `TicketScopeForbiddenError`로 먼저 막는다.
    """
    request_id = request.scope.get("state", {}).get("experience_map_request_id")
    if not request_id:
        logger.error("scope=turn 티켓 없이 턴 실행 엔드포인트에 도달했습니다: %s", request.url.path)
        raise TicketInvalidError()
    return request_id


def _ticket_attachment_ids(request: Request) -> tuple[str, ...]:
    """턴 티켓의 `aids`. 첨부는 요청 본문이 아니라 이 값만 인정한다."""
    return tuple(request.scope.get("state", {}).get("experience_map_attachment_ids", ()))


def _require_session_owner(request: Request, session_id: str) -> None:
    """경로 `session_id` 가 티켓의 `sid` 와 같은지 재확인한다.

    미들웨어가 이미 검사하지만, 라우터가 바뀌어도 깨지지 않도록 여기서도 본다.
    """
    ticket_sid = request.scope.get("state", {}).get("experience_map_session_id")
    if ticket_sid and ticket_sid != session_id:
        raise SessionForbiddenError()


def _error_response(exc: ExperienceMapError) -> JSONResponse:
    """스트림 시작 전 오류는 JSON 이다 (API 명세 2-3)."""
    return JSONResponse(status_code=exc.status_code, content=exc.to_response().model_dump())


# ===== 엔드포인트 =====


@router.post(
    "/sessions",
    response_model=CreateSessionResponse,
    summary="세션 생성",
    description="메인 서버가 티켓 발급 과정에서 호출합니다. X-API-Key 인증입니다.",
)
@compatibility_router.post(
    "/sessions",
    response_model=CreateSessionResponse,
    summary="세션 생성 (메인 서버 호환 경로)",
    description="메인 서버의 현재 호출 경로와 호환하기 위한 별칭입니다. X-API-Key 인증입니다.",
    include_in_schema=False,
)
async def create_session(payload: CreateSessionRequest):
    service = get_service()
    try:
        session_id, session_status = await service.create_session(payload.user_id, payload.block_id)
    except ExperienceMapError as exc:
        return _error_response(exc)

    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content=CreateSessionResponse(session_id=session_id, status=session_status).model_dump(),
    )


@router.get(
    "/sessions/{session_id}/state",
    response_model=SessionStateResponse,
    summary="세션 상태 조회",
    description="화면 새로고침·재접속 시 호출합니다.",
)
async def get_session_state(request: Request, session_id: str):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        state = await get_service().get_session_state(user_id, session_id)
    except ExperienceMapError as exc:
        return _error_response(exc)
    return state


@router.get(
    "/sessions/{session_id}/requests/{request_id}",
    response_model=RequestStateResponse,
    summary="요청 결과 조회",
    description="SSE 단절 뒤 저장된 결과를 복구합니다.",
)
async def get_request_state(request: Request, session_id: str, request_id: str):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        return await get_service().get_request_state(user_id, session_id, request_id)
    except ExperienceMapError as exc:
        return _error_response(exc)


@router.post(
    "/sessions/{session_id}/requests/{request_id}/cancel",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="작업 중지",
    description="진행 중인 요청에 중지를 요청합니다(프론트 요청, 2026-09-20).",
)
async def cancel_request(request: Request, session_id: str, request_id: str):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        await get_service().cancel_request(user_id, session_id, request_id)
    except ExperienceMapError as exc:
        return _error_response(exc)
    # JSONResponse(content=None)은 본문에 "null"을 실어 204가 Content-Length와 어긋났다.
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/sessions/{session_id}/messages",
    response_model=MessagesResponse,
    summary="대화 히스토리 조회",
    description="재접속 시 지난 대화 내용을 이어서 보여줄 때 호출합니다.",
)
async def get_messages(
    request: Request,
    session_id: str,
    cursor: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        return await get_service().get_messages(user_id, session_id, cursor=cursor, limit=limit)
    except ExperienceMapError as exc:
        return _error_response(exc)


@router.post(
    "/sessions/{session_id}/chat/stream",
    summary="채팅 스트림",
    description=(
        "multipart의 `request` part(JSON)로 메시지를 받습니다. 첨부는 메인 서버에 올린 뒤 "
        "턴 티켓의 `aids`로 전달하며, `files` part는 받지 않습니다(422). "
        "같은 request_id로 다시 보내면 완료된 결과를 재전송하거나 대기 중 선택을 다시 보여줍니다."
    ),
    responses=_STREAM_RESPONSES,
    response_class=_EventStreamDocResponse,
)
async def chat_stream(
    request: Request,
    session_id: str,
    request_body: str = Form(..., alias="request"),
    files: list[UploadFile] = File(default=[]),
):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        request_id = _ticket_request_id(request)
        if files:
            raise InvalidRequestError("파일은 메인 서버에 먼저 올리고 티켓으로 전달해 주세요.")
        try:
            body = ChatStreamRequest.model_validate_json(request_body)
        except ValidationError as exc:
            raise InvalidRequestError("요청 형식이 올바르지 않습니다.") from exc
        service = get_service()
        turn = await service.prepare_chat(
            user_id,
            session_id,
            request_id,
            user_message=body.user_message,
            view=body.view,
            attachment_ids=_ticket_attachment_ids(request),
        )
    except ExperienceMapError as exc:
        return _error_response(exc)
    finally:
        for file in files:
            await file.close()
    return stream_run(lambda emit: service.run_chat(turn, emit), request_id=request_id)


@router.post(
    "/sessions/{session_id}/requests/{request_id}/selection/stream",
    summary="경험 선택 제출 스트림",
    description=(
        "선택을 기다리는 요청에 고른 경험을 넘겨 정리·저장까지 이어 실행합니다. "
        "본문은 `{selection_id, candidate_ids}`입니다. 턴·조회 티켓 모두 사용할 수 있습니다. "
        "겹침·만료·이미 처리된 선택은 `error` 이벤트로 알립니다."
    ),
    responses=_STREAM_RESPONSES,
    response_class=_EventStreamDocResponse,
)
async def selection_stream(
    request: Request,
    session_id: str,
    request_id: str,
    payload: dict = Body(...),
):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        try:
            submission = parse_selection_submission(payload)
        except ValidationError as exc:
            raise InvalidRequestError("선택 형식이 올바르지 않습니다.") from exc
        service = get_service()
        await service.require_request(user_id, session_id, request_id)
    except ExperienceMapError as exc:
        return _error_response(exc)
    return stream_run(
        lambda emit: service.submit_selection(user_id, session_id, request_id, submission, emit),
        request_id=request_id,
    )


@router.post(
    "/sessions/{session_id}/retry/stream",
    summary="재시도 스트림",
    description=(
        "실패한 요청을 다시 실행합니다(화면 '다시 시도하기'). 턴 티켓의 `rid`가 다시 실행할 요청입니다. "
        "세션의 마지막 요청이고, 재시도할 수 있는 실패이며, 실패 후 24시간 안이어야 합니다. "
        "본문은 없고 저장된 원문·첨부를 그대로 씁니다. 먼저 저장 기록을 확인해 이미 반영됐으면 "
        "다시 실행하지 않고 완료합니다. 이벤트는 채팅 스트림과 같습니다."
    ),
    responses=_RETRY_RESPONSES,
    response_class=_EventStreamDocResponse,
)
async def retry_stream(request: Request, session_id: str):
    try:
        user_id = _ticket_user_id(request)
        _require_session_owner(request, session_id)
        request_id = _ticket_request_id(request)
        service = get_service()
        await service.require_retry(user_id, session_id, request_id)
    except ExperienceMapError as exc:
        return _error_response(exc)
    return stream_run(
        lambda emit: service.run_retry(user_id, session_id, request_id, emit),
        request_id=request_id,
    )


__all__ = ["router"]
