"""프로그램 설명: 여섯 도구의 설명·입력 형식과 실행 연결

모델에 보여 줄 도구 설명을 정의하고, 모델이 부른 도구를 검사해 실행한다.
도구마다 폴더 하나를 쓰며 입력 형식은 `<도구>/tool.py`에 둔다.
ToolRegistry()는 비어 있고, 실제 도구 등록은 assembly.build_tool_registry가 한다.

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2027.01.02

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 정리 도구는 저장을 요청했을 때만 부르도록 설명 수정, 잘못된 출처·카테고리 이름을 고칠 방법과 문장 일부 수정·이동·되살리기 방법, 이력에 바뀐 내용이 있음을 안내 [FO-256] |
| 2027.01.02 | 이상우 | 명시적 저장 요청 없이 새 경험과 보완 정보를 정리하도록 안내 [FO-293] |
"""

from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass

from langchain_core.utils.function_calling import convert_to_openai_tool
from pydantic import ValidationError

from features.experience_agent.integrations.contracts import BIGINT_ID_PATTERN
from features.experience_agent.tools.block_edit.tool import BlockEditInput
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolInput,
    ToolResult,
)
from features.experience_agent.tools.conversation_lookup.tool import ConversationLookupInput
from features.experience_agent.tools.experience_lookup.tool import ExperienceLookupInput
from features.experience_agent.tools.experience_organize.tool import (
    ExperienceOrganizeInput,
    file_id_ref,
)
from features.experience_agent.tools.file_lookup.tool import FileLookupInput
from features.experience_agent.tools.map_change_lookup.tool import MapChangeLookupInput

ToolHandler = Callable[[ToolInput, ToolExecutionContext], Awaitable[ToolResult]]


@dataclass(frozen=True)
class ToolDefinition:
    name: str
    description: str
    input_model: type[ToolInput]
    edits_draft: bool = False

    def sdk_schema(self) -> dict:
        """SDK가 중첩 모델 참조를 해석하도록 Pydantic 모델을 도구 형식으로 변환한다."""
        schema = convert_to_openai_tool(self.input_model)
        schema["function"]["name"] = self.name
        schema["function"]["description"] = self.description
        return schema


TOOL_DEFINITIONS = (
    ToolDefinition(
        "experience_lookup",
        "경험 맵에 저장된 내용 검색·활동 읽기·블록 읽기. 사용자의 과거 발언은 conversation_lookup. "
        "단어 찾기는 search(활동 안이면 activity_id, 이름으로 말한 그룹·활동은 group_name·activity_name), "
        "has_more가 true면 next_cursor로 이어 읽기. "
        '예: {"action": "search", "query": "결제 오류"} '
        '→ {"action": "read_block", "block_id": "<검색 결과 block_id>", "include_children": true} '
        '또는 {"action": "read_activity", "activity_id": "<활동 ID>"}',
        ExperienceLookupInput,
    ),
    ToolDefinition(
        "conversation_lookup",
        "사용자가 전에 채팅에서 말한 내용 검색·앞뒤 대화 읽기(맵 저장 내용은 experience_lookup). "
        "query는 원문에 있을 짧은 단어 몇 개(단어별로 찾고 많이 맞는 발언부터). 과거 AI 응답은 사실 근거가 아닙니다. "
        "범위는 scope current(현재 활동, 기본)·activity(activity_id 필요)·all(본인 전체 활동), "
        "has_more가 true면 같은 입력의 cursor에 next_cursor 값을 넣어 이어 읽기. "
        '예: {"action": "search", "query": "주문 처리 시간"} '
        '→ {"action": "read", "message_id": <검색 결과 message_id>, "before_turns": 1, "after_turns": 1}',
        ConversationLookupInput,
    ),
    ToolDefinition(
        "file_lookup",
        "첨부파일 찾기·원문 검색·읽기. 읽은 범위·남은 범위와 출처를 확인합니다. "
        '예: {"action": "search"} → {"action": "read", "file_id": "<search 결과 file_id>"} '
        '→ {"action": "search_content", "file_id": "<file_id>", "query": "검색어1, 검색어2"}',
        FileLookupInput,
    ),
    ToolDefinition(
        "experience_organize",
        "채팅·첨부의 새 경험과 보완 정보를 현재 활동에 바로 정리합니다. 저장을 요청하지 않아도, "
        "경험인지 모호해도 승인 없이 호출합니다. 단순 질문·작업 지시 자체·저장 제외·보류·무관한 말은 뺍니다. "
        "첨부가 여러 개면 나눠 부르지 말고 한 번에 모든 file_id를 source_refs에 넣습니다. "
        "여러 활동을 고를 때는 이 도구가 선택 카드를 제공합니다. "
        "이미 저장된 문장의 수정·삭제·이동은 block_edit을 씁니다. "
        "새 사용자 카테고리 생성과 그 아래 정리를 함께 요청했다면 먼저 block_edit의 "
        "create_category로 생성안을 만들고, 그 결과 item_id를 정리 대상에 넣으세요. "
        "이번 사용자 발언은 서버 실행 정보의 current_message_source_id, "
        "이전 사용자 발언·파일은 조회 결과의 source_id를 source_refs에 사용합니다. "
        "첨부파일 전체를 정리하려면 file_id를 source_refs에 넣습니다. 서버가 파일 전체를 읽으므로 "
        "file_lookup으로 먼저 나눠 읽지 않아도 됩니다. "
        "검색 발췌에 source_id가 없으면 먼저 해당 대화를 read로 읽습니다. "
        "이번 변경안에서 만든 사용자 카테고리는 target_category_item_id에 생성 작업 ID를, "
        "이전에 저장된 사용자 카테고리는 experience_lookup으로 확인한 블록 ID를 "
        "target_category_id에 전달합니다.",
        ExperienceOrganizeInput,
        True,
    ),
    ToolDefinition(
        "block_edit",
        "현재 활동의 활동명 변경·블록 수정·삭제·이동·카테고리 생성안을 준비합니다. "
        "대상이 모호하면 먼저 사용자에게 묻고, 수정 문장은 직접 완성하세요. "
        "삭제·이동·활동명 변경·카테고리 생성의 explicit_request에는 서버의 current_message_id와 "
        "사용자 원문에서 그대로 인용한 quote를 넣습니다. 이동은 first·last·after와 after_id를 사용합니다. "
        "create_category의 content에는 설명이 아니라 사용자가 말한 카테고리 이름만 그대로 넣습니다. "
        "블록 내용은 update, 활동 이름은 rename_activity. 문장 일부만 바꾸면 old_text에 바꿀 부분만 최대한 짧게, "
        "content에 새 표현만 넣습니다. 사용자가 말하지 않은 앞뒤 말은 old_text에 넣지 않습니다. "
        '예: "정확도 90%를 정확도 95%로 바꿔줘" → {"action": "update", "target_id": "<block_id>", '
        '"old_text": "정확도 90%", "content": "정확도 95%"} '
        "저장된 문장을 다른 카테고리로 옮기는 요청은 move입니다. target_id는 그 문장, parent_id는 도착 카테고리의 "
        "block_id이며 모르면 experience_lookup search로 카테고리 이름을 찾습니다. staged는 답변 뒤 자동 저장됩니다. "
        "restore는 삭제한 문장을 원문 그대로 되살립니다. target_id는 map_change_lookup history의 "
        "deleted_block_ids 값이고 content와 parent_id는 넣지 않습니다. "
        "사용자가 같은 메시지에서 취소한 요청은 넣지 않고, 이미 넣었으면 revise_draft로 뺍니다. "
        "revise_draft는 이번 요청 변경안 작업을 빼거나 고칠 때만: expected_draft_version=직전 결과의 "
        "draft.version(맵 버전 아님), reason, remove_item_ids 또는 replace_item_ids·"
        "replacement_items(같은 순서, content·placement·after_id만).",
        BlockEditInput,
        True,
    ),
    ToolDefinition(
        "map_change_lookup",
        "실제 저장 이력과 특정 요청의 저장 결과를 조회합니다. history는 현재 활동이 기본이며 "
        "activity_id로 다른 본인 활동을 선택할 수 있습니다. history의 changes에 바뀐 내용이 있고, "
        "더 필요하면 request_id를 read_result로 읽습니다. has_more면 next_cursor로 이어 읽습니다. "
        "과거 결과를 현재 맵 상태나 되돌리기 가능 여부로 단정하지 않습니다.",
        MapChangeLookupInput,
    ),
)


def _input_problems(error: ValidationError) -> str:
    """모델이 고칠 수 있도록 잘못된 항목과 사유만 알리고 입력값은 되돌려 보내지 않는다."""
    problems = []
    for item in error.errors(include_input=False, include_url=False)[:3]:
        field = ".".join(str(part) for part in item["loc"]) or "입력 전체"
        if item["type"] == "extra_forbidden":
            reason = "허용되지 않는 항목입니다"
        elif item["type"].startswith("uuid"):
            # 오류 문구에 입력 글자가 섞이지 않게 형식만 알린다.
            reason = "UUID 형식이어야 합니다. 이름이 아니라 조회 결과의 ID를 넣으세요"
        elif (
            item["type"] == "string_pattern_mismatch"
            and item.get("ctx", {}).get("pattern") == BIGINT_ID_PATTERN
        ):
            # 이름을 ID 칸에 넣는 실수가 잦아, ID를 얻는 방법까지 알린다.
            reason = (
                "숫자 ID여야 합니다. 이름은 넣을 수 없습니다. 그룹·활동 이름은 experience_lookup의 "
                "group_name·activity_name에, 그 밖의 이름은 search의 query에 넣어 ID를 얻으세요"
            )
        else:
            reason = str(item["msg"]).removeprefix("Value error, ")
        problems.append(f"{field}: {reason}")
    return "확인할 항목 — " + "; ".join(problems)


class ToolRegistry:
    """서버 코드가 명시적으로 연결한 핸들러만 실행하며 동적 함수 import는 하지 않는다."""

    def __init__(self, handlers: Mapping[str, ToolHandler] | None = None) -> None:
        self._definitions = {item.name: item for item in TOOL_DEFINITIONS}
        self._handlers = dict(handlers or {})
        if set(self._handlers) - self._definitions.keys():
            raise ValueError("정의되지 않은 도구는 등록할 수 없습니다.")
        if any(not callable(handler) for handler in self._handlers.values()):
            raise ValueError("도구에는 실행 가능한 핸들러가 필요합니다.")

    @property
    def enabled_names(self) -> tuple[str, ...]:
        return tuple(name for name in self._definitions if name in self._handlers)

    def sdk_schemas(self) -> list[dict]:
        return [self._definitions[name].sdk_schema() for name in self.enabled_names]

    async def execute(
        self, name: str, arguments: dict, context: ToolExecutionContext
    ) -> ToolResult:
        """입력·원문 근거를 검증하고 인증 범위는 서버가 만든 context로만 전달한다."""
        if name not in self._definitions or name not in self._handlers:
            raise ToolDispatchError("tool_unavailable", "현재 사용할 수 없는 도구입니다.")
        definition = self._definitions[name]
        arguments = dict(arguments)
        if name == "block_edit" and arguments.get("action") == "create_category":
            if arguments.get("parent_id") is None:
                arguments["parent_id"] = context.request.activity_id
        if name == "experience_organize" and (
            arguments.get("source_refs") is None or arguments.get("source_refs") in ([], ())
        ):
            current_ref = f"message:{context.request.message_id}"
            original = context.request.user_message or ""
            # 과거 발언이나 파일을 지칭하면 현재 지시문을 원문으로 대체하지 않는다.
            refers_elsewhere = any(
                word in original
                for word in (
                    "이전",
                    "지난",
                    "앞서",
                    "아까",
                    "전에",
                    "위에서",
                    "파일",
                    "첨부",
                    "대화",
                    "기록",
                )
            )
            if (
                original
                and not refers_elsewhere
                and any(
                    source.source_id == current_ref
                    and source.kind == "message"
                    and source.text == original
                    for source in context.sources
                )
            ):
                arguments["source_refs"] = [current_ref]
        try:
            arguments = definition.input_model.model_validate(arguments)
        except ValidationError as error:
            raise ToolDispatchError(
                "invalid_tool_input",
                "도구 입력을 이름·입력 스키마에 맞게 수정해 다시 호출해주세요. "
                + _input_problems(error),
            ) from None
        if isinstance(arguments, ExperienceOrganizeInput):
            known = {source.source_id for source in context.sources}
            # 파일 ID(UUID)는 핸들러가 현재 활동 첨부인지 확인하고 파일 전체를 읽는다.
            if any(ref not in known and file_id_ref(ref) is None for ref in arguments.source_refs):
                if any(ref.isdigit() for ref in arguments.source_refs):
                    raise ToolDispatchError(
                        "unknown_source",
                        "맵 블록 ID는 source_refs에 쓸 수 없습니다. 저장된 문장을 옮기거나 고치려는 것이면 사용자에게 "
                        "원문을 묻지 말고 block_edit을 호출하세요. 옮기기: action=move, target_id=그 블록 ID, "
                        "parent_id=도착 카테고리의 block_id(모르면 experience_lookup search로 카테고리 이름 검색). "
                        "새 경험을 정리하는 중이면 activity_files의 file_id나 conversation_lookup read 결과의 "
                        "source_id를 넣으세요.",
                    )
                raise ToolDispatchError(
                    "unknown_source",
                    "source_refs에 쓸 수 없는 값이 있습니다. 맵 블록 ID는 원문이 아니며 다시 조회해도 쓸 수 "
                    "없습니다. 첨부파일의 경험이면 activity_files의 file_id를, 대화의 경험이면 "
                    "conversation_lookup read 결과의 source_id를 넣어 다시 호출하세요.",
                )
        if isinstance(arguments, BlockEditInput):
            proof = arguments.explicit_request
            if proof is not None and (
                int(proof.message_id) != context.request.message_id
                or proof.quote not in (context.request.user_message or "")
            ):
                raise ToolDispatchError(
                    "invalid_request_evidence",
                    "현재 사용자 원문과 일치하는 요청 근거가 필요합니다."
                    + (
                        " update에는 필수가 아니니 explicit_request를 빼고 다시 호출하세요. 사용자에게 묻지 않습니다."
                        if arguments.action == "update"
                        else ""
                    ),
                )
            if (
                arguments.action == "rename_activity"
                and arguments.target_id != context.request.activity_id
            ):
                raise ToolDispatchError(
                    "activity_scope_mismatch", "현재 활동의 이름만 변경할 수 있습니다."
                )
            if (
                arguments.action == "create_category"
                and arguments.parent_id != context.request.activity_id
            ):
                raise ToolDispatchError(
                    "activity_scope_mismatch", "사용자 카테고리는 현재 활동 바로 아래에 생성합니다."
                )
        result = await self._handlers[name](arguments, context)
        if not isinstance(result, ToolResult):
            raise TypeError("도구 결과는 ToolResult여야 합니다.")
        result = ToolResult.model_validate(result.model_dump(mode="json"))
        if not definition.edits_draft and result.draft is not None:
            raise ValueError("조회 도구는 변경안을 수정할 수 없습니다.")
        return result
