"""프로그램 설명: 모델 호출 → 도구 실행 → 답변 → 저장 순서를 잇는 LangGraph 흐름

도구는 한 번에 하나씩 실행하고 단계마다 checkpoint를 남겨, 중간에 멈춰도 끝낸 일을 알 수 있다.
저장 요청은 checkpoint에 먼저 남긴 뒤 한 번만 보낸다.

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2027.01.03

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 도구에 최근 대화 전달 [FO-256] |
| 2026.12.23 | 최진혁 | 도구 결과의 입력 한도를 오래된 대화를 뺀 기준으로 검사 [FO-256] |
| 2026.12.28 | 최진혁 | 바로 뒤 단계와 겹치는 실행 확인 제거, 단계별 시간 기록 [FO-280] |
| 2026.12.30 | 최진혁 | 경험을 고르기 전에 만들어 뺀 정리를 카테고리 저장 실패로 보지 않기 [FO-281] |
| 2027.01.02 | 이상우 | 경험을 고른 뒤 다시 정리할 때도 고른 경험의 원문만 쓰도록 제한 [FO-293] |
| 2027.01.03 | 이상우 | 사용자가 고른 경험을 AI가 변경안에서 모두 빼지 못하게 막음 [FO-293] |
"""

import json
from collections import Counter
from datetime import UTC, datetime

from langchain_core.messages import AIMessage, ToolMessage, messages_from_dict, messages_to_dict
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime

from features.experience_agent.agent.agent import (
    AgentExecutionContext,
    ExecutionStoppedError,
    invoke_agent,
)
from features.experience_agent.agent.commit import build_commit_request, send_commit
from features.experience_agent.agent.context import ContextBudgetExceededError, load_active_work
from features.experience_agent.agent.progress import step
from features.experience_agent.agent.state import AgentState
from features.experience_agent.agent.timing import measure
from features.experience_agent.tools.contracts import (
    ToolDispatchError,
    ToolExecutionContext,
    ToolResult,
)
from features.experience_agent.tools.experience_organize.selection.early_drafts import (
    EXCLUDED_STATUS,
)
from features.experience_agent.tools.experience_organize.selection.selection_resume import (
    check_chosen_kept,
    chosen_scope_args,
    with_chosen_notice,
)

# 도구 결과 뒤에 이어질 다음 도구 호출·짧은 오류 결과를 위한 여유분.
TOOL_RESULT_MARGIN_TOKENS = 2_000


def pending_tool_calls(state: AgentState) -> list[dict]:
    """현재 요청에서 아직 결과가 기록되지 않은 도구 호출을 원래 순서대로 반환한다."""
    calls: dict[str, dict] = {}
    for message in messages_from_dict(list(state.tool_messages)):
        if isinstance(message, AIMessage):
            calls.update((call["id"], call) for call in message.tool_calls)
        else:
            calls.pop(message.tool_call_id, None)
    return list(calls.values())


async def reserve_model(state: AgentState, runtime: Runtime[AgentExecutionContext]) -> dict:
    """호출 횟수는 관측용으로 기록하며 상한을 적용하지 않는다. 실행 확인은 호출 직전에 한다."""
    return {"model_calls": state.model_calls + 1}


async def agent_node(state: AgentState, runtime: Runtime[AgentExecutionContext]) -> dict:
    async with step(runtime.context.progress, "agent"):
        return await invoke_agent(state, runtime.context)


async def reserve_tool(state: AgentState, runtime: Runtime[AgentExecutionContext]) -> dict:
    """도구 실행 횟수만 기록하며 상한을 적용하지 않는다. 실행 확인은 실행 직전에 한다."""
    return {"tool_calls": state.tool_calls + 1}


def _result_payload(result: ToolResult) -> dict:
    return {
        "status": "awaiting_input" if result.requires_input else "ok",
        "data": result.data,
        "sources": [
            source.model_dump(mode="json")
            if result.sources_in_message
            else {"source_id": source.source_id, "kind": source.kind}
            for source in result.sources
        ],
        "draft": result.draft.model_dump(mode="json") if result.draft is not None else None,
    }


def _result_message(call: dict, result: ToolResult) -> ToolMessage:
    return ToolMessage(
        content=json.dumps(_result_payload(result), ensure_ascii=False),
        name=call["name"],
        tool_call_id=call["id"],
    )


def _check_tool_message_budget(
    message: ToolMessage,
    *,
    previous: list,
    skipped: list[ToolMessage],
    execution: AgentExecutionContext,
) -> None:
    """체크포인트 저장 전 실제 입력 한도를 검사해 복원 불가능한 도구 결과를 차단한다."""
    limit = execution.budget.input_limit
    used = execution.count_tokens([*previous, message, *skipped])
    if used > limit:
        raise ContextBudgetExceededError(used, limit)


async def tool_node(state: AgentState, runtime: Runtime[AgentExecutionContext]) -> dict:
    """한 번에 도구 하나만 실행해 이미 완료한 호출 결과를 checkpoint에 남긴다."""
    execution = runtime.context
    await execution.guard()
    call = pending_tool_calls(state)[0]
    # 한도를 넘으면 오래된 대화부터 빼므로, 다 뺐을 때도 들어가지 않는지로 판단한다.
    base = (execution.base_context, *execution.base_context.shorter)[-1]
    previous = [
        *base.messages,
        *messages_from_dict(list(state.tool_messages)),
    ]

    def fits(result: ToolResult, keep_ratio: float = 0.0) -> bool:
        """다음 모델 호출에서 이 결과까지 입력 한도 안에 들어가는지 같은 계산기로 확인한다.

        keep_ratio만큼은 이후 도구 호출·답변을 위해 비워 둔다.
        """
        limit = execution.budget.input_limit
        used = execution.count_tokens([*previous, _result_message(call, result)])
        return used + TOOL_RESULT_MARGIN_TOKENS + int(limit * keep_ratio) <= limit

    context = ToolExecutionContext(
        request=state.request.model_copy(deep=True),
        activity=state.activity.model_copy(deep=True),
        tool_call_id=call["id"],
        sources=tuple(item.model_copy(deep=True) for item in state.sources),
        draft=state.draft.model_copy(deep=True),
        call_counts=Counter(
            message["data"].get("name")
            for message in state.tool_messages
            if message.get("type") == "tool"
        ),
        fits=fits,
        recent_turns=execution.recent_turns,
    )
    # 도구 이름은 모델이 지으므로 등록된 이름만 로그에 남긴다.
    step_name = call["name"] if call["name"] in execution.tools.enabled_names else "unknown_tool"
    try:
        async with step(execution.progress, call["name"]):
            with measure(step_name):
                args = call["args"]
                if call["name"] == "experience_organize":
                    args = chosen_scope_args(state, args)
                elif call["name"] == "block_edit":
                    check_chosen_kept(state, args)
                result = await execution.tools.execute(call["name"], args, context)
                if call["name"] == "experience_organize":
                    result = with_chosen_notice(state, result)
    except ToolDispatchError as error:
        await execution.guard()
        message = ToolMessage(
            content=json.dumps(
                {"status": "error", "code": error.code, "message": error.message},
                ensure_ascii=False,
            ),
            name=call["name"],
            tool_call_id=call["id"],
            status="error",
        )
        _check_tool_message_budget(message, previous=previous, skipped=[], execution=execution)
        return {"tool_messages": [*state.tool_messages, *messages_to_dict([message])]}
    except TimeoutError:
        raise
    except Exception:
        raise ExecutionStoppedError(
            "tool_execution_failed", "도구 처리에 실패했습니다. 다시 요청해 주세요."
        ) from None
    await execution.guard()
    sources = {item.source_id: item for item in state.sources}
    for source in result.sources:
        if source.source_id in sources and sources[source.source_id] != source:
            raise ExecutionStoppedError(
                "source_conflict", "같은 원문 참조에 서로 다른 내용이 있어 처리를 중단했습니다."
            )
        sources[source.source_id] = source
    draft = result.draft or state.draft
    previous_receipts = {receipt.item_id: receipt for receipt in state.draft.edit_call_receipts}
    next_receipts = {receipt.item_id: receipt for receipt in draft.edit_call_receipts}
    if any(next_receipts.get(key) != receipt for key, receipt in previous_receipts.items()) or (
        call["name"] != "block_edit" and set(next_receipts) != set(previous_receipts)
    ):
        raise ExecutionStoppedError(
            "draft_call_history_conflict", "변경안의 편집 기록이 달라 처리를 중단했습니다."
        )
    if draft != state.draft and draft.version != state.draft.version + 1:
        raise ExecutionStoppedError(
            "draft_version_conflict", "변경안 버전이 맞지 않아 처리를 중단했습니다."
        )
    work = state.active_work if result.active_work is None else result.active_work
    active = load_active_work(state.request, state.activity, work, now=datetime.now(UTC))
    if result.requires_input and not any(item.kind in ("question", "selection") for item in active):
        raise ExecutionStoppedError(
            "invalid_wait_state", "사용자에게 확인할 질문·선택 정보를 확인하지 못했습니다."
        )
    skipped_messages: list[ToolMessage] = []
    if result.requires_input:
        # 같은 묶음의 나머지는 실행하지 않고 대기 사유를 연결해 미완료 호출을 남기지 않는다.
        for skipped in pending_tool_calls(state)[1:]:
            skipped_messages.append(
                ToolMessage(
                    content=json.dumps({"status": "skipped", "code": "awaiting_input"}),
                    name=skipped["name"],
                    tool_call_id=skipped["id"],
                    status="error",
                )
            )
    result_message = _result_message(call, result)
    _check_tool_message_budget(
        result_message,
        previous=previous,
        skipped=skipped_messages,
        execution=execution,
    )
    messages = [*state.tool_messages, *messages_to_dict([result_message, *skipped_messages])]
    candidate = AgentState.model_validate(
        {
            **state.checkpoint_values(),
            "sources": [source.model_dump(mode="json") for source in sources.values()],
            "draft": draft.model_dump(mode="json"),
            "active_work": [item.model_dump(mode="json") for item in active],
            "tool_messages": messages,
            "phase": "awaiting_input" if result.requires_input else "working",
        }
    )
    return {
        key: candidate.checkpoint_values()[key]
        for key in ("sources", "draft", "active_work", "tool_messages", "phase")
    }


def _unfinished_category_content(state: AgentState) -> bool:
    """사용자가 새 카테고리에 요청한 내용이 실패한 채 일부만 저장되지 않도록 한다."""
    targets_by_call: dict[str, str] = {}
    revise_calls: set[str] = set()
    completed: dict[str, bool] = {}
    children: dict[str, set[str]] = {}
    removed: set[str] = set()
    for message in messages_from_dict(list(state.tool_messages)):
        if isinstance(message, AIMessage):
            for call in message.tool_calls:
                args = call.get("args", {})
                target = args.get("target_category_item_id")
                if call.get("name") == "experience_organize" and isinstance(target, str):
                    targets_by_call[call["id"]] = target
                elif call.get("name") == "block_edit" and args.get("action") == "revise_draft":
                    revise_calls.add(call["id"])
        elif isinstance(message, ToolMessage) and message.tool_call_id in revise_calls:
            # 사용자가 변경안 보정으로 직접 뺀 작업. 성공한 보정 결과만 센다.
            try:
                payload = json.loads(message.content)
                data = payload.get("data") if payload.get("status") == "ok" else None
                if isinstance(data, dict) and data.get("status") == "revised":
                    removed.update(str(i) for i in data.get("removed_item_ids") or ())
            except (TypeError, ValueError, AttributeError):
                pass
        elif isinstance(message, ToolMessage) and message.tool_call_id in targets_by_call:
            target = targets_by_call[message.tool_call_id]
            try:
                payload = json.loads(message.content)
                data = payload.get("data")
                if isinstance(data, dict) and data.get("status") == EXCLUDED_STATUS:
                    continue  # 사용자가 고르지 않아 뺀 정리는 실패가 아니다.
                plan = data.get("plan") if isinstance(data, dict) else None
                completed[target] = (
                    payload.get("status") == "ok"
                    and isinstance(plan, dict)
                    and plan.get("status") == "planned"
                )
                if completed[target]:
                    children.setdefault(target, set()).update(
                        str(item.get("change", {}).get("item_id"))
                        for item in plan.get("items") or ()
                        if isinstance(item, dict)
                    )
            except (TypeError, ValueError, AttributeError):
                completed[target] = False
    ids = {item.get("item_id") for item in state.draft.items}
    return any(
        target in ids
        and (
            not success
            or not (
                any(
                    item.get("action") == "add" and item.get("parent_item_id") == target
                    for item in state.draft.items
                )
                # 정리한 하위 내용을 사용자가 모두 직접 뺀 경우는 실패가 아니다.
                or (children.get(target) and children[target] <= removed)
            )
        )
        for target, success in completed.items()
    )


async def finalize(state: AgentState, runtime: Runtime[AgentExecutionContext]) -> dict:
    """답변을 확인하고, 변경안이 있으면 보낼 저장 요청을 먼저 checkpoint에 남긴다.

    저장할 것이 없으면 실행 확인은 완료 직전에 실행기가 한다.
    """
    if pending_tool_calls(state) or not state.final_responses:
        raise ExecutionStoppedError("incomplete_response", "처리 결과를 확인하지 못했습니다.")
    if state.commit_request is not None or state.commit_result is not None:
        raise ExecutionStoppedError("invalid_state", "이미 저장 단계에 들어간 요청입니다.")
    if _unfinished_category_content(state):
        raise ExecutionStoppedError(
            "category_content_incomplete",
            "카테고리에 넣을 내용을 완성하지 못해 변경안을 저장하지 않았습니다.",
        )
    if not state.draft.items:
        return {"phase": "finished"}
    if runtime.context.committer is None:
        raise ExecutionStoppedError(
            "commit_not_connected",
            "변경안은 준비됐지만 저장 기능이 연결되지 않아 맵에 반영하지 않았습니다.",
        )
    # 이미 중지된 요청을 저장 대기로 남기면 보내지 않았는데도 저장 여부를 계속 확인하게 된다.
    await runtime.context.guard()
    request = build_commit_request(state)
    return {"commit_request": request.model_dump(mode="json"), "phase": "commit_pending"}


async def commit(state: AgentState, runtime: Runtime[AgentExecutionContext]) -> dict:
    """저장 요청이 checkpoint에 남은 뒤에만 한 번 전송한다. 실패 판단은 commit.py가 한다."""
    if state.commit_request is None or runtime.context.committer is None:
        raise ExecutionStoppedError("invalid_state", "저장 요청을 확인하지 못했습니다.")
    await runtime.context.guard()
    async with step(runtime.context.progress, "commit"):
        with measure("commit"):
            result = await send_commit(runtime.context.committer, state.commit_request)
    candidate = AgentState.model_validate(
        {
            **state.checkpoint_values(),
            "commit_result": result.model_dump(mode="json"),
            "phase": "committed",
        }
    )
    values = candidate.checkpoint_values()
    return {key: values[key] for key in ("commit_result", "phase")}


def build_agent_graph(checkpointer: BaseCheckpointSaver):
    """checkpoint 없이는 단계별 중단·복구가 불가능하므로 저장소를 반드시 받는다."""
    if checkpointer is None:
        # Studio 안에서 실행되면 상위 그래프의 임시 저장소를 조용히 물려받으므로 명시적으로 막는다.
        raise ValueError("에이전트 그래프에는 checkpoint 저장소가 필요합니다.")
    graph = StateGraph(AgentState, context_schema=AgentExecutionContext)
    for name, node in (
        ("reserve_model", reserve_model),
        ("agent", agent_node),
        ("reserve_tool", reserve_tool),
        ("tools", tool_node),
        ("finalize", finalize),
        ("commit", commit),
    ):
        graph.add_node(name, node)
    graph.add_edge(START, "reserve_model")
    graph.add_edge("reserve_model", "agent")
    graph.add_conditional_edges(
        "agent",
        lambda state: "reserve_tool" if pending_tool_calls(state) else "finalize",
        {"reserve_tool": "reserve_tool", "finalize": "finalize"},
    )
    graph.add_edge("reserve_tool", "tools")
    graph.add_conditional_edges(
        "tools",
        lambda state: END
        if state.phase == "awaiting_input"
        else ("reserve_tool" if pending_tool_calls(state) else "reserve_model"),
        {END: END, "reserve_tool": "reserve_tool", "reserve_model": "reserve_model"},
    )
    graph.add_conditional_edges(
        "finalize",
        lambda state: "commit" if state.phase == "commit_pending" else END,
        {"commit": "commit", END: END},
    )
    graph.add_edge("commit", END)
    return graph.compile(checkpointer=checkpointer)
