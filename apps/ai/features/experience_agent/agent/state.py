"""프로그램 설명: 신규 LangGraph 실행 상태 정의

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.17 | 최진혁 | 요청별 실행 상태와 checkpoint 직렬화 형식 구현 [FO-247] |
| 2026.12.22 | 최진혁 | 변경안 보정 호출 기록에 보정한 작업의 새 지문 보관 [FO-254] |

## 역할

현재 요청, 출처, 유효한 질문·선택, 변경안과 실행 결과의 직렬화 가능한 형식을 정의한다.
실행 상태 보관·복구는 기존 common/checkpointer와 연결한다.

## 구현 상태

상태 형식만 정의한다. 도구 실행·변경안 보정·맵 저장은 각 실행 계층에서 처리한다.
"""

from typing import Annotated, Literal, Self

from langchain_core.messages import AIMessage, ToolMessage, messages_from_dict
from pydantic import BaseModel, ConfigDict, Field, JsonValue, model_validator

from features.experience_agent.agent.context import ActiveWork, ContextRequest, CurrentActivity
from features.experience_agent.integrations.contracts import CommitRequest, CommitResult
from features.experience_agent.storage.turns import TurnInput


class _StateModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class SourceEvidence(_StateModel):
    """정리 문장의 근거가 되는 원문과 출처이며 요약으로 원문을 대체하지 않는다."""

    source_id: str = Field(min_length=1)
    kind: Literal["message", "file"]
    text: str
    location: dict[str, JsonValue]


class EditCallReceipt(_StateModel):
    """변경안 항목이 수정·삭제돼도 남는 블록 편집 호출 기록."""

    item_id: str = Field(min_length=1)
    fingerprint: str = Field(pattern=r"^[0-9a-f]{64}$")
    item_fingerprint: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")
    # revise_draft가 고친 작업 ID → 고친 뒤 지문. 앞선 기록은 바꾸지 않고 보정 호출이 새로 남긴다.
    revised_items: dict[str, str] = Field(default_factory=dict)


class DraftState(_StateModel):
    """저장 전 계획만 보관하며 실제 맵 정책 검증은 별도 계층에서 수행한다."""

    version: int = Field(default=0, ge=0, strict=True)
    items: tuple[dict[str, JsonValue], ...] = ()
    validation_errors: tuple[dict[str, JsonValue], ...] = ()
    edit_call_receipts: tuple[EditCallReceipt, ...] = ()

    @model_validator(mode="after")
    def unique_items(self) -> Self:
        """교체·제외 대상 작업을 식별할 수 있도록 item_id 중복·누락을 막는다."""
        seen: set[str] = set()
        for item in self.items:
            item_id = item.get("item_id")
            if not isinstance(item_id, str) or not item_id.strip() or item_id in seen:
                raise ValueError("변경안 작업에는 유일한 item_id가 필요합니다.")
            seen.add(item_id)
        receipt_ids = [receipt.item_id for receipt in self.edit_call_receipts]
        if len(receipt_ids) != len(set(receipt_ids)):
            raise ValueError("블록 편집 호출 기록은 중복할 수 없습니다.")
        return self


class AgentState(_StateModel):
    """요청 하나의 LangGraph 상태. 실행권·DB 연결·인증 키는 저장하지 않는다."""

    schema_version: Literal[1]
    request: ContextRequest
    request_hash: Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
    activity: CurrentActivity
    phase: Literal["working", "awaiting_input", "commit_pending", "committed", "finished"] = (
        "working"
    )
    sources: tuple[SourceEvidence, ...] = ()
    # 현재 요청 안의 AI 도구 호출·결과만 보관한다. 시스템 지침·최근 대화는 재구성한다.
    tool_messages: tuple[dict[str, JsonValue], ...] = ()
    active_work: tuple[ActiveWork, ...] = ()
    draft: DraftState = Field(default_factory=DraftState)
    commit_request: CommitRequest | None = None
    commit_result: CommitResult | None = None
    final_responses: tuple[str, ...] = ()
    model_calls: int = Field(default=0, ge=0, strict=True)
    tool_calls: int = Field(default=0, ge=0, strict=True)
    repair_attempts: int = Field(default=0, ge=0, strict=True)

    @model_validator(mode="after")
    def validate_scope(self) -> Self:
        """현재 요청·활동·변경안·저장 결과가 같은 소유 범위를 가리키는지 검사한다."""
        request = self.request
        if (request.user_id, request.activity_id) != (
            self.activity.user_id,
            self.activity.activity_id,
        ):
            raise ValueError("현재 요청과 활동 소속이 일치하지 않습니다.")
        ids = [source.source_id for source in self.sources]
        if len(ids) != len(set(ids)):
            raise ValueError("원문 출처 ID는 유일해야 합니다.")
        for work in self.active_work:
            if (work.user_id, work.session_id, work.activity_id) != (
                request.user_id,
                request.session_id,
                request.activity_id,
            ) or (work.kind == "draft" and work.request_id != request.request_id):
                raise ValueError("진행 상태가 현재 요청의 범위와 다릅니다.")
        if self.commit_request is not None:
            commit = self.commit_request
            if (
                commit.user_id != request.user_id
                or commit.request_id != request.request_id
                or commit.activity_id != request.activity_id
                or commit.base_activity_version != self.activity.activity_version
                or commit.base_map_version != self.activity.map_version
            ):
                raise ValueError("저장 요청의 소속·기준 버전이 다릅니다.")
        if self.commit_result is not None:
            result = self.commit_result
            if (
                result.request_id != str(request.request_id)
                or result.activity_id != request.activity_id
                or result.previous_activity_version != self.activity.activity_version
                or result.activity_version != self.activity.activity_version + 1
                or result.map_version != result.previous_version + 1
            ):
                raise ValueError("저장 결과의 소속·활동 버전이 다릅니다.")
        if self.phase in ("commit_pending", "committed") and self.commit_request is None:
            raise ValueError("저장 단계에는 확정한 저장 요청이 필요합니다.")
        if self.phase == "committed" and self.commit_result is None:
            raise ValueError("저장 완료 단계에는 실제 저장 결과가 필요합니다.")
        if self.phase == "finished" and not self.final_responses:
            raise ValueError("종료 단계에는 최종 답변이 필요합니다.")
        if any(not text.strip() for text in self.final_responses):
            raise ValueError("최종 답변은 빈 문자열일 수 없습니다.")
        if any(message.get("type") not in ("ai", "tool") for message in self.tool_messages):
            raise ValueError("현재 도구 호출·결과만 보관할 수 있습니다.")
        self._validate_tool_messages()
        return self

    def _validate_tool_messages(self) -> None:
        """도구 호출 ID·이름을 보존하며 결과 대기 중인 마지막 호출 묶음은 허용한다."""
        try:
            messages = messages_from_dict(list(self.tool_messages))
        except (KeyError, TypeError, ValueError):
            raise ValueError("도구 호출·결과의 메시지 형식이 올바르지 않습니다.") from None
        used: set[str] = set()
        pending: dict[str, str] = {}
        for message in messages:
            if isinstance(message, AIMessage):
                if pending or message.invalid_tool_calls or not message.tool_calls:
                    raise ValueError("이전 도구 결과를 확보한 뒤 다음 호출을 기록해야 합니다.")
                for call in message.tool_calls:
                    if not call["id"] or not call["name"] or call["id"] in used:
                        raise ValueError("도구 호출 ID는 유일해야 합니다.")
                    used.add(call["id"])
                    pending[call["id"]] = call["name"]
            elif isinstance(message, ToolMessage):
                expected = pending.pop(message.tool_call_id, None)
                if expected is None or (message.name is not None and message.name != expected):
                    raise ValueError("도구 호출과 결과의 ID·이름이 일치하지 않습니다.")
        if pending and self.phase in ("commit_pending", "committed", "finished"):
            raise ValueError("도구 결과를 모두 확보하기 전에는 저장·완료할 수 없습니다.")

    def checkpoint_values(self) -> dict[str, JsonValue]:
        """노드는 전체 상태 대신 필요한 필드만 갱신하되 값은 JSON 형식으로 저장한다."""
        return self.model_dump(mode="json")


def create_initial_state(
    turn: TurnInput, *, message_id: int, activity: CurrentActivity
) -> AgentState:
    """원문 선저장 후 새 요청의 상태를 만들며 이전 요청의 변경안은 가져오지 않는다."""
    request = ContextRequest(
        user_id=turn.user_id,
        session_id=turn.session_id,
        activity_id=turn.activity_id,
        request_id=turn.request_id,
        message_id=message_id,
        user_message=turn.user_message,
        attachments=[item.model_dump(mode="json") for item in turn.attachments],
    )
    return AgentState(
        schema_version=1, request=request, request_hash=turn.request_hash(), activity=activity
    )
