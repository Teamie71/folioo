"""프로그램 설명: 실제로 반영된 모호한 경험의 내용과 판단 근거를 완료 답변에 담는다.

작성자: 이상우
최초 작성일: 2027.01.02
최근 수정일: 2027.01.03

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2027.01.03 | 이상우 | 답변이 길면 판단 근거 예시를 줄임 [FO-293] |
"""

from features.experience_agent.agent.state import AgentState

_CLUES = {
    "action": "어떤 행동을 했는지",
    "outcome": "어떤 결과나 변화가 있었는지",
    "learning": "무엇을 배웠는지",
    "activity": "어떤 상황에서 활동이 진행됐는지",
}

# 카카오톡은 답변이 1000자에서 잘리므로 안내가 본답을 밀어내지 않게 한다.
_MAX_EXAMPLES = 3
_MAX_ANSWER_CHARS = 1_000


def with_experience_explanation(state: AgentState) -> AgentState:
    """승인된 작업 ID와 원문 참조를 대조해 제외·실패·중복된 내용은 안내하지 않는다."""
    if state.commit_result is None or not state.final_responses:
        return state
    clues = {
        source.source_id: _CLUES[key]
        for source in state.sources
        if source.location.get("selection_id")
        and isinstance(key := source.location.get("inferred_from"), str)
        and key in _CLUES
    }
    if not clues:
        return state
    applied = {item.item_id for item in state.commit_result.applied}
    # 같은 인용에서 파생된 제목과 세부 블록을 반복해 나열하지 않는다.
    examples: dict[str, str] = {}
    for item in state.draft.items:
        content, refs = item.get("content"), item.get("source_refs")
        if (
            item["item_id"] not in applied
            or item.get("action") not in ("add", "update")
            or not isinstance(content, str)
            or not content.strip()
            or not isinstance(refs, list)
        ):
            continue
        for ref in refs:
            if isinstance(ref, str) and ref in clues:
                if len(content) > len(examples.get(ref, "")):
                    examples[ref] = content
    if not examples:
        return state
    lines = []
    for ref, content in examples.items():
        short = content if len(content) <= 100 else content[:99].rstrip() + "…"
        line = f"원문에 {clues[ref]} 드러나서 ‘{short}’ 부분을 경험으로 보고 기록했어요."
        if line not in lines:
            lines.append(line)
    responses = list(state.final_responses)
    # 본답이 길면 예시를 줄인다. 판단 근거는 꼭 알려야 하므로 하나는 남긴다.
    room = _MAX_ANSWER_CHARS - sum(len(text) + 2 for text in responses)
    for count in range(min(len(lines), _MAX_EXAMPLES), 0, -1):
        rest = len(lines) - count
        more = [f"이 밖에 {rest}건도 같은 방식으로 판단해 기록했어요."] if rest else []
        text = "\n".join([*lines[:count], *more])
        if len(text) <= room:
            break
    responses[-1] = text + "\n\n" + responses[-1]
    return state.model_copy(update={"final_responses": tuple(responses)})
