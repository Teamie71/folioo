"""프로그램 설명: 사용자가 시킨 편집과 변경안을 비교하는 규칙 검증

말뜻을 읽는 LLM은 대역으로 바꾸고, 읽은 결과로 코드가 내리는 결론만 본다.

작성자: 최진혁
최초 작성일: 2026.12.22
"""

from dataclasses import replace
from types import SimpleNamespace

import pytest

from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.handler import build_block_edit
from features.experience_agent.tools.block_edit.request_check import _compare_restore
from features.experience_agent.tools.contracts import ToolDispatchError
from features.experience_agent.tools.intent import RequestedEdit, StructuredIntentModel
from features.experience_agent.tools.map_change_lookup.changes import DeletedText
from tests.test_features.test_experience_agent.fake_intent import FakeIntent, asked
from tests.test_features.test_experience_agent.test_tools.test_block_edit.test_block_edit_delete import (
    scope as edit_scope,
)


def _turn(answer):
    # 비교에는 최근 대화의 글만 쓰인다.
    return SimpleNamespace(message=SimpleNamespace(user_message="", ai_responses=[answer]))


async def _edit(intent, action="delete", answer=None, message="Delete it", **args):
    context, snapshot = edit_scope.__wrapped__()
    context = replace(
        context,
        request=context.request.model_copy(update={"user_message": message}),
        recent_turns=(_turn(answer),) if answer else (),
    )

    class Reader:
        async def get_activity_snapshot(self, user_id, activity_id):
            return snapshot

    registry = ToolRegistry({"block_edit": build_block_edit(Reader(), intent=intent)})
    call = {
        "action": action,
        "explicit_request": {"message_id": "30", "quote": message},
        **({"target_id": "22"} if action in ("delete", "move") else {}),
        **args,
    }
    return await registry.execute("block_edit", call, context)


async def _code(*args, **kwargs):
    try:
        result = await _edit(*args, **kwargs)
    except ToolDispatchError as error:
        return error.code
    return result.data["status"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("edits", "expected"),
    [
        ([asked("delete", "22")], "staged"),
        # 여러 일을 함께 시켰으면 그중 하나이면 된다.
        ([asked("move", "26"), asked("delete", "22")], "staged"),
        # 묻기만 했거나, 말렸거나, 남의 말을 옮겼거나, 다른 일을 시켰다.
        ([asked("delete", "22", form="question")], "edit_not_requested"),
        ([asked("delete", "22", form="stop")], "edit_not_requested"),
        ([asked("delete", "22", form="quoted")], "edit_not_requested"),
        ([asked("edit_text", "22")], "edit_not_requested"),
        ([], "edit_not_requested"),
        # 시켰다가 번복한 말을 둘로 나눠 읽었다.
        ([asked("delete", "22"), asked("delete", "22", form="stop")], "edit_not_requested"),
        # 무엇을 말렸는지 비워 읽어도 번복으로 본다.
        (
            [asked("delete", "22"), asked("delete", form="stop", pointing="pronoun")],
            "edit_not_requested",
        ),
        # 맵에 없는 다른 문장을 말렸거나, 다른 문장은 말렸지만 이 문장은 시켰다.
        ([asked("delete", "22"), asked("delete", form="stop", refers_to="회의")], "staged"),
        ([asked("delete", "22"), asked("delete", "26", form="stop")], "staged"),
        ([asked("delete", "26")], "wrong_target"),
        ([asked("delete")], "request_intent_unclear"),
        ([asked("delete", "22", "26")], "request_intent_unclear"),
        ([asked("delete", "22", "26", refers_to="결제 오류 개선")], "staged"),
        ([asked("delete", "22", pointing="any")], "request_intent_unclear"),
    ],
)
async def test_delete_runs_only_when_this_sentence_was_asked(edits, expected):
    assert await _code(FakeIntent(*edits)) == expected


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("refers_to", "answer", "expected"),
    [
        ("결제 오류 개선", "'결제 오류 개선'은 짧아요. 삭제할까요?", "staged"),
        ("'결제오류 개선' 문장", "'결제 오류 개선'은 짧아요. 삭제할까요?", "staged"),
        # 방금 지운 비슷한 문장을 가리킨 말로 이 문장을 지우지 않는다.
        (
            "결제 오류 개선 사례",
            "'결제 오류 개선 사례' 문장을 삭제했습니다.",
            "request_intent_unclear",
        ),
        ("결제 오류", "'결제 오류' 문장을 삭제했습니다.", "request_intent_unclear"),
        # 더 긴 문장을 지웠는데 비슷한 이 문장으로 바꿔 읽었다.
        ("결제 오류 개선", "'결제 오류 개선 사례' 문장을 삭제했습니다.", "request_intent_unclear"),
        # 따옴표 없이 물어도 알아듣되, 더 긴 다른 문장은 같은 문장으로 보지 않는다.
        ("결제 오류 개선", "결제 오류 개선을 삭제할까요?", "staged"),
        (
            "결제 오류 개선",
            "결제 오류 개선을 위한 캐시 도입을 삭제할까요?",
            "request_intent_unclear",
        ),
        ("결제 오류 개선", "결제 오류 개선 사례를 삭제할까요?", "request_intent_unclear"),
        ("결제 오류 개선", "이런 문장이 있어요.\n결제 오류 개선\n삭제할까요?", "staged"),
        # 최근 대화에 나온 적 없는 문장을 가리켰다고 읽으면 믿지 않는다.
        ("결제 오류 개선", "'결제 오류' 문장을 삭제했습니다.", "request_intent_unclear"),
        ("결제 오류 개선", None, "request_intent_unclear"),
    ],
)
async def test_pointing_word_must_mean_a_sentence_in_recent_talk(refers_to, answer, expected):
    intent = FakeIntent(asked("delete", "22", pointing="pronoun", refers_to=refers_to))
    assert await _code(intent, answer=answer) == expected


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("destination", "expected"),
    [(["26"], "staged"), (["21"], "wrong_target"), ([], "request_intent_unclear")],
)
async def test_move_needs_the_place_the_user_said(destination, expected):
    intent = FakeIntent(asked("move", "22", destination_ids=destination))
    assert await _code(intent, action="move", parent_id="26") == expected


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("name", "expected"),
    [("새 칸", "staged"), ("새 칸 카테고리", "staged"), ("다른 칸", "wrong_target")],
)
async def test_new_name_must_be_what_the_user_said(name, expected):
    intent = FakeIntent(asked("create_category", new_name=name))
    assert (
        await _code(intent, action="create_category", parent_id="20", content="새 칸") == expected
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("stopped", "expected"),
    [("새 칸", "edit_not_requested"), (None, "edit_not_requested"), ("수상", "staged")],
)
async def test_taken_back_category_is_not_created(stopped, expected):
    intent = FakeIntent(
        asked("create_category", new_name="새 칸"),
        asked("create_category", form="stop", new_name=stopped),
    )
    assert (
        await _code(intent, action="create_category", parent_id="20", content="새 칸") == expected
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("message", "answer", "expected"),
    [
        ("'새 칸' 만들어줘", None, "staged"),
        ("응", "'새 칸' 카테고리를 만들까요?", "staged"),
        ("Create a category", None, "request_intent_unclear"),
    ],
)
async def test_unread_name_must_appear_in_the_talk(message, answer, expected):
    intent = FakeIntent(asked("create_category"))
    code = await _code(
        intent,
        action="create_category",
        parent_id="20",
        content="새 칸",
        message=message,
        answer=answer,
    )
    assert code == expected


@pytest.mark.parametrize(
    ("said", "pointing", "target", "expected"),
    [
        ("결제 오류 개선", "named", "1", "matches"),
        ("결제 오류 개선", "named", "2", "other"),
        # 둘 다 맞거나 겹치는 말이 없으면 사용자에게 묻는다.
        ("결제", "named", "1", "unclear"),
        ("회의록", "named", "1", "unclear"),
        # "방금 지운 거"는 가장 최근에 지운 문장만 가리킨다.
        (None, "pronoun", "1", "matches"),
        (None, "pronoun", "2", "unclear"),
        ("없는 글", "named", "9", "unclear"),
    ],
)
def test_restore_needs_the_deleted_sentence_the_user_said(said, pointing, target, expected):
    deleted = [
        DeletedText("1", "인턴 > 문제해결 > 결제 오류 개선", True, False),
        DeletedText("2", "인턴 > 문제해결 > 결제 화면 개발", False, False, 1),
    ]
    edit = RequestedEdit.model_validate(asked("restore", refers_to=said, pointing=pointing))
    assert _compare_restore(edit, target, deleted, "") == expected


@pytest.mark.parametrize(
    ("said", "message", "expected"),
    [
        # 같은 문장을 두 곳에서 지웠으면 위치를 말해야 하나로 정해진다.
        ("대상", "대상 되살려줘", ["unclear", "unclear", "other"]),
        ("대상", "수상에 있던 대상 되살려줘", ["matches", "unclear", "other"]),
        # 한 번에 여러 문장을 지웠으면 "방금 지운 거"로는 정할 수 없다.
        (None, "방금 지운 거 되살려줘", ["unclear", "unclear", "unclear"]),
    ],
)
def test_ambiguous_restore_is_asked_again(said, message, expected):
    paths = ["수상 > 대상", "배운 점 > 대상", "수상 > 장학금"]
    deleted = [DeletedText(str(i), f"인턴 > {path}", True, False) for i, path in enumerate(paths)]
    edit = RequestedEdit.model_validate(asked("restore", refers_to=said, pointing="pronoun"))
    assert [_compare_restore(edit, str(i), deleted, message) for i in range(3)] == expected


@pytest.mark.asyncio
async def test_ordinary_word_in_the_request_is_not_a_new_name():
    intent = FakeIntent(asked("rename_activity"))
    message = "Rename this activity"
    code = await _code(
        intent, action="rename_activity", target_id="20", content="activity", message=message
    )
    assert code == "request_intent_unclear"


@pytest.mark.asyncio
async def test_move_after_a_sentence_accepts_that_sentence_as_the_place():
    intent = FakeIntent(asked("move", "22", destination_ids=["25"]))
    place = {"action": "move", "parent_id": "21", "placement": "after", "after_id": "25"}
    assert await _code(intent, **place) == "staged"


@pytest.mark.asyncio
async def test_proposed_edit_is_hidden_and_failure_changes_nothing():
    intent = FakeIntent(asked("delete", "22"))
    await _edit(intent)
    # 고른 대상을 미리 보여 주면 그쪽으로 끌려가 판단한다.
    assert set(intent.payloads[0]) == {
        "activity_name",
        "map",
        "recent_conversation",
        "user_message",
    }
    assert await _code(FakeIntent(fails=True)) == "intent_check_failed"


@pytest.mark.asyncio
async def test_text_update_is_not_checked():
    intent = FakeIntent(fails=True)
    assert (
        await _code(intent, action="update", target_id="22", content="결제 성공률 개선") == "staged"
    )
    assert intent.payloads == []


@pytest.mark.asyncio
async def test_model_failure_becomes_none_without_logging_user_text(caplog):
    class Broken:
        calls = 0

        def with_structured_output(self, schema, method):
            return self

        async def ainvoke(self, messages):
            self.calls += 1
            raise RuntimeError("사용자 원문")

    broken = Broken()
    assert await StructuredIntentModel(broken).read_request({"user_message": "사용자 원문"}) is None
    assert broken.calls == 2 and "사용자 원문" not in caplog.text


@pytest.mark.asyncio
async def test_same_request_is_judged_once():
    class Model:
        calls = 0

        def with_structured_output(self, schema, method):
            return self

        async def ainvoke(self, messages):
            self.calls += 1
            return {"final_request": "", "edits": []}

    model = Model()
    intent = StructuredIntentModel(model)
    for message in ("지워줘", "지워줘", "옮겨줘"):
        assert await intent.read_request({"user_message": message}) is not None
    assert model.calls == 2
