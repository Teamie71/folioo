"""프로그램 설명: 실행 결과를 화면용 SSE 이벤트로 변환

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 단계 진행·저장 결과·답변·선택 요청·오류·종료 이벤트 변환 [FO-252] |
| 2026.12.21 | 최진혁 | 같은 세션의 다른 요청이 실행 중이면 접수 안 됨(session_busy)으로 종료 [FO-252] |
| 2026.12.21 | 최진혁 | 재시도 동시 요청 거절 안내 [FO-252] |

이벤트 순서(정상 저장): processing_started → node_status* → commit_result
→ message_complete(result) → processing_complete. 선택 대기는 experience_selection_required 뒤
processing_complete(status=running)로 스트림을 닫고, 제출 스트림이 이어서 같은 순서로 보낸다.
내부 실행권·원문·checkpoint 값은 이벤트에 넣지 않는다.
"""

from pydantic import BaseModel

from app.schemas.experience_map import (
    CommitResultEvent,
    CompletedMessage,
    ErrorEvent,
    ErrorEventPayload,
    MessageCompleteEvent,
    NodeStatusEvent,
    ProcessingCompleteEvent,
    ProcessingStartedEvent,
)
from features.experience_agent.agent.progress import STEP_PHRASES, StepName, StepStatus
from features.experience_agent.agent.runtime import AgentRunResult
from features.experience_agent.integrations.contracts import CommitResult
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
)

DEFAULT_ERROR = "요청을 처리하지 못했어요. 다시 시도해 주세요."

# 요청을 닫지 않고 거절한 경우(blocked 등)의 화면 문구.
BLOCKED_MESSAGES = {
    "selection_overlap": "고른 경험이 고르지 않은 경험과 같은 문장을 쓰고 있어요. 함께 골라 주세요.",
    "selection_unavailable": "선택 기한이 지났거나 이미 처리된 선택이에요. 화면을 새로고침해 주세요.",
    "commit_check_required": "저장 결과를 확인하고 있어요. 잠시 뒤 다시 확인해 주세요.",
    "request_in_progress": "이미 처리 중인 요청이 있어요. 잠시 뒤 다시 확인해 주세요.",
    "session_busy": "다른 요청을 처리하고 있어요. 끝난 뒤 다시 보내 주세요.",
    "retry_required": "이전 요청이 처리되지 않았어요. 새로 요청해 주세요.",
    "activity_deleted": "활동이 삭제되었거나 바뀌어 처리하지 못했어요.",
    "request_scope_mismatch": "요청 정보를 확인하지 못했어요. 새로 요청해 주세요.",
    "retry_not_allowed": "이미 다시 시도 중이거나 다시 시도할 수 없는 요청이에요.",
}


def started_event(request_id: str) -> ProcessingStartedEvent:
    return ProcessingStartedEvent(request_id=request_id)


def step_event(name: StepName, status: StepStatus) -> NodeStatusEvent:
    return NodeStatusEvent(
        node=name, status=status, phrase=STEP_PHRASES[name] if status == "running" else None
    )


def _error(code: str, message: str, details: dict | None = None) -> ErrorEvent:
    return ErrorEvent(error=ErrorEventPayload(code=code, message=message, details=details))


def finished_events(
    result: AgentRunResult,
    *,
    request_id: str,
    session_id: str,
    selection: SelectionRequiredEvent | None = None,
) -> list[BaseModel]:
    """실행이 끝난 뒤 보낼 이벤트. 저장·답변은 DB에 확정된 값만 사용한다."""
    row, message = result.request, result.message
    if (
        row is not None
        and message is not None
        and (result.status in ("completed", "replay") or row.status == "completed")
    ):
        events: list[BaseModel] = []
        commit = CommitResult.model_validate(row.result) if row.result else None
        if commit is not None:
            events.append(CommitResultEvent(result=commit))
        for text in message.ai_responses:
            events.append(
                MessageCompleteEvent(
                    message=CompletedMessage(
                        request_id=request_id,
                        session_id=session_id,
                        response_kind="result",
                        ai_response=text,
                        committed=commit is not None,
                        map_version=commit.map_version if commit is not None else None,
                        can_revert=bool(commit and commit.can_revert),
                    )
                )
            )
        events.append(ProcessingCompleteEvent(request_id=request_id, status="completed"))
        return events
    if result.status == "awaiting_input":
        if selection is None:
            return [
                _error("selection_unavailable", BLOCKED_MESSAGES["selection_unavailable"]),
                ProcessingCompleteEvent(request_id=request_id, status="running"),
            ]
        return [selection, ProcessingCompleteEvent(request_id=request_id, status="running")]
    if result.status == "failed":
        error = (row.error if row is not None else None) or {}
        return [
            _error(
                result.code or error.get("code") or "agent_execution_failed",
                error.get("message") or DEFAULT_ERROR,
            ),
            ProcessingCompleteEvent(request_id=request_id, status="failed"),
        ]
    if result.status == "running" and row is None:
        # 같은 세션의 다른 요청이 실행 중이라 이 요청은 접수되지 않았다. 다시 보낼 수 있다.
        return [
            _error("session_busy", BLOCKED_MESSAGES["session_busy"]),
            ProcessingCompleteEvent(request_id=request_id, status="failed"),
        ]
    code = {"running": "request_in_progress", "retry_required": "retry_required"}.get(
        result.status, result.code or "agent_execution_failed"
    )
    status = row.status if row is not None and row.status in ("running", "failed") else "running"
    if result.status == "retry_required":
        status = "failed"
    return [
        _error(code, BLOCKED_MESSAGES.get(code, DEFAULT_ERROR), result.detail),
        ProcessingCompleteEvent(request_id=request_id, status=status),
    ]


__all__ = ["BLOCKED_MESSAGES", "finished_events", "started_event", "step_event"]
