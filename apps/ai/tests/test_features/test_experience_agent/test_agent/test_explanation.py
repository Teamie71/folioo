"""프로그램 설명: 모호한 경험을 저장한 뒤 판단 근거를 안내하는 범위 검증

작성자: 이상우
최초 작성일: 2027.01.02
"""

from types import SimpleNamespace

import pytest

from features.experience_agent.agent.explanation import with_experience_explanation


class State(SimpleNamespace):
    def model_copy(self, update):
        return State(**{**vars(self), **update})


def source(source_id, clue="action"):
    return SimpleNamespace(
        source_id=source_id, location={"selection_id": "s", "inferred_from": clue}
    )


def block(item_id, content, *refs, action="add"):
    return {"item_id": item_id, "action": action, "content": content, "source_refs": list(refs)}


def state(items, sources, applied, committed=True):
    result = SimpleNamespace(applied=[SimpleNamespace(item_id=i) for i in applied])
    return State(
        draft=SimpleNamespace(items=tuple(items)),
        sources=tuple(sources),
        commit_result=result if committed else None,
        final_responses=("정리했어요.",),
    )


def test_saved_unclear_experience_is_explained_before_the_answer():
    before = state(
        [block("a", "대기열 분리", "q"), block("b", "입장 대기열 분리 운영", "q")],
        [source("q")],
        ["a", "b"],
    )
    (answer,) = with_experience_explanation(before).final_responses
    # 같은 인용에서 나온 제목과 세부 문장은 한 번만 안내한다.
    assert answer.count("경험으로 보고 기록했어요") == 1
    assert "‘입장 대기열 분리 운영’" in answer and "어떤 행동을 했는지" in answer
    assert answer.endswith("\n\n정리했어요.")


@pytest.mark.parametrize(
    "case",
    [
        state([block("a", "대기열 분리", "q")], [source("q")], [], committed=False),
        state([block("a", "대기열 분리", "q")], [source("q")], []),
        state([block("a", "대기열 분리", "other")], [source("q")], ["a"]),
        state([block("a", "대기열 분리", "q")], [source("q", clue=None)], ["a"]),
        state([block("a", "대기열 분리", "q", action="delete")], [source("q")], ["a"]),
    ],
    ids=["not_committed", "dropped", "other_source", "clear", "deleted"],
)
def test_nothing_is_added_without_a_saved_unclear_experience(case):
    assert with_experience_explanation(case).final_responses == ("정리했어요.",)


def test_many_explanations_leave_room_for_the_answer():
    ids = [str(n) for n in range(5)]
    items = [block(i, f"{i}번 " + "가" * 200, i) for i in ids]
    before = state(items, [source(i) for i in ids], ids)
    (answer,) = with_experience_explanation(before).final_responses
    assert answer.count("경험으로 보고 기록했어요") == 3 and "이 밖에 2건" in answer
    assert len(answer) < 600


def test_long_answer_keeps_one_explanation_and_fits_the_limit():
    ids = [str(n) for n in range(5)]
    items = [block(i, f"{i}번 " + "가" * 200, i) for i in ids]
    before = state(items, [source(i) for i in ids], ids)
    before.final_responses = ("나" * 750,)
    (answer,) = with_experience_explanation(before).final_responses
    assert answer.count("경험으로 보고 기록했어요") == 1 and "이 밖에 4건" in answer
    assert len(answer) <= 1000 and answer.endswith("나" * 750)
