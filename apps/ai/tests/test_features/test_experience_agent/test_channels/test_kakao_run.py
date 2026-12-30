"""프로그램 설명: 카카오 턴의 실행·45초 안내·번호 선택·복구 검증

실행기와 DB는 실제 코드를 쓰고 AI·맵 저장·카카오·메인 서버만 대역으로 바꾼다.

작성자: 최진혁
최초 작성일: 2026.12.23
"""

import asyncio
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

import httpx
import pytest
import pytest_asyncio
from langchain_core.messages import AIMessage

from features.experience_agent.agent.agent import ExecutionStoppedError
from features.experience_agent.agent.context import ContextBudgetExceededError
from features.experience_agent.agent.prompts import KAKAO_GUIDE, MAIN_AGENT_SYSTEM_PROMPT
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.agent.state import AgentState
from features.experience_agent.api.expired_selections import ExpiredSelectionWorker
from features.experience_agent.api.service import ExperienceMapService
from features.experience_agent.channels.kakao import config
from features.experience_agent.channels.kakao.schemas import KakaoTurnRequest
from features.experience_agent.channels.kakao.service import KakaoTurnService
from features.experience_agent.errors import (
    IdempotencyKeyReusedError,
    InvalidRequestError,
    KakaoNotConfiguredError,
    SessionNotFoundError,
)
from features.experience_agent.storage.kakao import KakaoTurnStore
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.experience_organize.contracts import SelectionSubmission
from features.experience_agent.tools.experience_organize.handler import build_organize_handler
from tests.test_features.test_experience_agent.fake_intent import FakeIntent
from tests.test_features.test_experience_agent.test_agent.test_agent_commit import FakeCommitter
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    MemoryMapReader,
    ScriptedModel,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selection.test_selection_resume import (
    TWO,
    Organized,
)

FAILURE_TEXT = "앗, 작업 중 오류가 발생했어요.\n웹에서 다시 시도해주세요."
CALLBACK = "https://bot-api.kakao.com/v1/x"
TWO_CANDIDATES = ("결제 오류를 해결했다.", "검수 업무를 자동화했다.")


class Outside:
    """카카오와 메인 서버 대역. 보낸 답장과 완료 통지를 남긴다."""

    def __init__(self):
        self.sent, self.notified, self.accepts = [], [], True
        self.delivery = "SUCCESS"

    async def send(self, url, payload):
        assert url == CALLBACK
        self.sent.append(payload)
        return self.delivery

    async def notify_turn_complete(self, *, user_id, request_id, outcome, delivery_status):
        self.notified.append((request_id, outcome, delivery_status))
        return self.accepts

    def text(self, index=-1):
        output = self.sent[index]["template"]["outputs"][0]
        return (output.get("simpleText") or {}).get("text") or output["textCard"]["description"]


class World:
    """테스트 하나의 사용자·세션과 가짜 바깥 세계."""

    def __init__(self, pool, repo, user_id, saver):
        self.repo, self.user_id, self.saver = repo, user_id, saver
        self.store, self.outside, self.committer = KakaoTurnStore(pool), Outside(), FakeCommitter()
        self.pool, self.intent = pool, FakeIntent()
        self.organized = Organized()

    def service(self, responses, candidates=("검수 업무를 자동화했다.",)):
        """같은 DB를 쓰는 새 서버."""
        handler = build_organize_handler(self.organized, Candidates(*candidates))
        self.model = ScriptedModel(responses)
        runtime = AgentRuntime(
            self.repo,
            MemoryMapReader(self.user_id),
            self.saver,
            model=self.model,
            tools=ToolRegistry({"experience_organize": handler}),
            committer=self.committer,
            intent=self.intent,
        )
        return KakaoTurnService(
            store=self.store,
            experience=ExperienceMapService(self.repo, runtime),
            notifier=self.outside,
            send_callback=self.outside.send,
        )

    async def session(self):
        return (await self.repo.sessions.get_or_create_session(self.user_id, "200")).session_id

    def request(self, utterance, *, seconds=50.0, **changes):
        data = {
            "user_id": self.user_id,
            "block_id": "200",
            "request_id": str(uuid.uuid4()),
            "utterance": utterance,
            "callback_url": CALLBACK,
            "expires_at": datetime.now(UTC) + timedelta(seconds=seconds),
        }
        return KakaoTurnRequest(**{**data, **changes})

    def organize(self, request_id):
        """AI가 정리 도구를 부르는 응답."""

        async def choose():
            message = await self.repo.messages.get_message(
                self.user_id, await self.session(), request_id
            )
            args = {"instruction": "정리해줘", "source_refs": [f"message:{message.id}"]}
            call = {"id": "organize", "name": "experience_organize", "args": args}
            return AIMessage(content="", tool_calls=[call])

        return choose

    async def send(self, service, request):
        """메시지를 보내고 뒤에서 도는 작업이 끝날 때까지 기다린다."""
        await service.accept(await self.session(), request)
        await finish(service)
        return await self.store.get(request.request_id)

    async def ask_two(self, **options):
        """경험이 둘인 메시지를 보내 번호 목록까지 받는다."""
        request = self.request(TWO, **options)
        service = self.service([self.organize(request.request_id)], TWO_CANDIDATES)
        return request, await self.send(service, request)

    async def reply(self, utterance, responses=None):
        answer = [AIMessage(content="정리했어요.")] if responses is None else responses
        return await self.send(self.service(answer, TWO_CANDIDATES), self.request(utterance))

    async def expire(self, *tables):
        for table in tables:
            column = "worker_lease_expires_at" if table == "ai_kakao_turn" else "lease_expires_at"
            await self.pool.execute(
                f"UPDATE {table} SET {column}=clock_timestamp()-interval '1 second'"
                " WHERE user_id=$1",
                int(self.user_id),
            )


async def ignore(event):
    """웹 화면으로 보내는 이벤트는 쓰지 않는다."""


async def finish(service):
    while service._jobs:
        await asyncio.wait_for(
            asyncio.gather(*service._jobs.values(), return_exceptions=True), timeout=20
        )


@pytest_asyncio.fixture
async def world(clean_db, repo, user_id, open_saver, monkeypatch):
    monkeypatch.setenv("KAKAO_WEB_EXPERIENCE_URL", "https://folioo.example/map")
    async with open_saver() as (_, saver):
        yield World(clean_db, repo, user_id, saver)


@pytest.mark.asyncio
async def test_one_experience_is_saved_and_answered_once(world):
    request = world.request("검수 업무를 자동화했다.")
    service = world.service(
        [world.organize(request.request_id), AIMessage(content="담당업무에 정리했어요.")]
    )
    row = await world.send(service, request)
    assert (row.state, row.delivery_status, row.complete_notified) == ("SUCCEEDED", "SUCCESS", True)
    assert row.callback_url is None and row.worker_token is None
    assert len(world.committer.sent) == 1
    assert len(world.outside.sent) == 1 and world.outside.text() == "담당업무에 정리했어요."
    assert world.outside.notified == [(request.request_id, "SUCCEEDED", "SUCCESS")]
    message = await world.repo.messages.get_message(
        world.user_id, await world.session(), request.request_id
    )
    assert message.user_message == request.utterance

    # 같은 요청이 다시 와도 실행하지 않고, 내용이 다르면 거절한다.
    await world.send(service, request)
    assert len(world.outside.sent) == 1
    with pytest.raises(IdempotencyKeyReusedError):
        await service.accept(
            await world.session(), request.model_copy(update={"utterance": "다른 말"})
        )
    assert await world.store.list_recoverable() == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("changes", "error"),
    [
        ({"callback_url": "https://evil.example/v1/x"}, InvalidRequestError),
        ({"block_id": "999"}, SessionNotFoundError),
        ({"user_id": "abc"}, InvalidRequestError),
    ],
)
async def test_wrong_request_is_rejected_before_it_is_saved(world, changes, error):
    request = world.request("정리해줘", **changes)
    service = world.service([])
    with pytest.raises(error):
        await service.accept(await world.session(), request)
    assert await world.store.get(request.request_id) is None and not service._jobs


@pytest.mark.asyncio
async def test_missing_setting_is_rejected_so_usage_is_refunded(world, monkeypatch):
    monkeypatch.delenv("KAKAO_WEB_EXPERIENCE_URL")
    with pytest.raises(KakaoNotConfiguredError) as caught:
        await world.service([]).accept(await world.session(), world.request("정리해줘"))
    assert caught.value.status_code == 400


@pytest.mark.asyncio
async def test_slow_work_sends_notice_first_and_still_saves(world, monkeypatch):
    monkeypatch.setattr(config, "INTERIM_MARGIN_SECONDS", 49.8)
    request = world.request("검수 업무를 자동화했다.")
    choose = world.organize(request.request_id)
    states = []

    async def slow():
        while not world.outside.sent:
            await asyncio.sleep(0.02)
        states.append((await world.store.get(request.request_id)).state)
        return await choose()

    row = await world.send(world.service([slow, AIMessage(content="정리했어요.")]), request)
    # 안내를 보낸 동안에도 진행 중이라 메인 서버가 끝난 것으로 보지 않는다.
    assert states == ["RUNNING"]
    assert len(world.outside.sent) == 1 and "아직 정리 중이에요" in world.outside.text()
    assert row.state == "SUCCEEDED" and len(world.committer.sent) == 1
    assert world.outside.notified == [(request.request_id, "SUCCEEDED", "SUCCESS")]


@pytest.mark.asyncio
async def test_work_longer_than_five_minutes_is_still_saved(world, monkeypatch):
    from features.experience_agent.channels.kakao import service as kakao

    monkeypatch.setattr(config, "INTERIM_MARGIN_SECONDS", 49.8)
    left = kakao._seconds_until

    def five_minutes_later(deadline, offset=0.0):
        """안내를 보낸 뒤에는 5분이 더 지난 것으로 본다."""
        return left(deadline, offset - 300) if world.outside.sent else left(deadline, offset)

    monkeypatch.setattr(kakao, "_seconds_until", five_minutes_later)
    request = world.request("검수 업무를 자동화했다.")
    choose = world.organize(request.request_id)

    async def slow():
        while not world.outside.sent:
            await asyncio.sleep(0.02)
        await asyncio.sleep(0.5)
        return await choose()

    service = world.service([slow, AIMessage(content="정리했어요.")])
    row = await world.send(service, request)
    assert row.state == "SUCCEEDED" and len(world.committer.sent) == 1
    # 늦은 결과는 카카오로 보내지 않고 웹의 대화 기록에 남긴다.
    assert len(world.outside.sent) == 1 and "아직 정리 중이에요" in world.outside.text()
    message = await world.repo.messages.get_message(
        world.user_id, await world.session(), request.request_id
    )
    assert message.ai_responses == ["정리했어요."]


@pytest.mark.asyncio
async def test_too_long_work_is_stopped_without_saving(world, monkeypatch):
    monkeypatch.setattr(config, "INTERIM_MARGIN_SECONDS", 49.9)
    monkeypatch.setattr(config, "STOP_AFTER_EXPIRY_SECONDS", -49.5)
    request = world.request("검수 업무를 자동화했다.")
    choose = world.organize(request.request_id)

    async def slow():
        row = None
        while row is None or not row.cancel_requested:
            await asyncio.sleep(0.02)
            row = await world.repo.requests.get_request(world.user_id, request.request_id)
        return await choose()

    row = await world.send(world.service([slow]), request)
    assert row.state == "FAILED" and world.committer.sent == []
    assert world.outside.notified == [(request.request_id, "FAILED", "SUCCESS")]


@pytest.mark.asyncio
async def test_work_that_ignores_the_stop_is_settled_later(world, monkeypatch):
    monkeypatch.setattr(config, "INTERIM_MARGIN_SECONDS", 49.9)
    monkeypatch.setattr(config, "STOP_AFTER_EXPIRY_SECONDS", -49.7)
    monkeypatch.setattr(config, "STOP_GRACE_SECONDS", 0.1)
    request = world.request("검수 업무를 자동화했다.")

    async def stuck():
        await asyncio.sleep(60)

    row = await world.send(world.service([stuck]), request)
    assert row.state == "RUNNING" and world.outside.notified == []
    await world.expire("ai_experience_request")
    later = world.service([])
    await later.recover()
    await finish(later)
    assert world.outside.notified == [(request.request_id, "FAILED", "SUCCESS")]
    assert world.committer.sent == []


@pytest.mark.asyncio
async def test_numbers_continue_the_waiting_request(world):
    first, row = await world.ask_two()
    assert row.state == "SUCCEEDED" and world.committer.sent == []
    assert "1. 결제 오류를 해결했다.\n2. 검수 업무를 자동화했다." in world.outside.text()

    answer = await world.reply("2번")
    assert answer.state == "SUCCEEDED" and world.outside.text() == "정리했어요."
    # 새 채팅이 아니라 기다리던 요청이 저장된다. 숫자는 AI에게 묻지 않는다.
    assert [sent["request_id"] for sent in world.committer.sent] == [first.request_id]
    assert world.intent.payloads == []
    saved = await world.repo.requests.get_request(world.user_id, first.request_id)
    chosen = saved.input_meta["selection_result"]
    assert chosen["selected_candidate_ids"] == [chosen["candidates"][1]["candidate_id"]]
    assert await world.repo.requests.get_request(world.user_id, answer.request_id) is None


@pytest.mark.asyncio
async def test_select_all_saves_every_experience_without_asking_the_model(world):
    first, _ = await world.ask_two()
    row = await world.reply("전체 선택")
    assert row.state == "SUCCEEDED" and world.intent.payloads == []
    assert [sent["request_id"] for sent in world.committer.sent] == [first.request_id]
    saved = await world.repo.requests.get_request(world.user_id, first.request_id)
    chosen = saved.input_meta["selection_result"]
    assert chosen["selected_candidate_ids"] == [c["candidate_id"] for c in chosen["candidates"]]


@pytest.mark.asyncio
async def test_kakao_guide_reaches_new_messages_and_answers_after_a_choice(world):
    await world.ask_two()
    first = world.model.calls[0][0].content
    await world.reply("1")
    after_choice = world.model.calls[0][0].content
    assert first == after_choice == MAIN_AGENT_SYSTEM_PROMPT + KAKAO_GUIDE


@pytest.mark.parametrize(
    "notice",
    [
        "파일은 Folioo 웹에서 올릴 수 있어요.",
        "새 활동은 Folioo 웹에서 만들 수 있어요.",
        "목록에 없는 활동은 Folioo 웹에서 이용할 수 있어요.",
        "되돌리기는 Folioo 웹에서 할 수 있어요.",
    ],
)
def test_web_only_features_are_explained_only_in_kakao(notice):
    assert notice in KAKAO_GUIDE and notice not in MAIN_AGENT_SYSTEM_PROMPT


@pytest.mark.asyncio
async def test_cancelling_closes_the_list_without_saving(world):
    first, _ = await world.ask_two()
    row = await world.reply("작업 취소", [])
    assert row.state == "FAILED" and world.outside.notified[-1][1] == "FAILED"
    assert world.outside.sent[-1]["template"]["outputs"] == [
        {
            "simpleText": {
                "text": "경험 정리 작업을 취소했어요.\n새로운 경험이나 요청을 보내 주세요."
            }
        }
    ]
    closed = await world.repo.requests.get_request(world.user_id, first.request_id)
    assert closed.status == "failed" and closed.error["code"] == "cancelled"
    assert world.committer.sent == [] and world.organized.calls == []
    # 새 채팅으로 실행하지 않고, 다음 메시지는 새 요청으로 받는다.
    assert await world.repo.requests.get_request(world.user_id, row.request_id) is None
    later = await world.reply("안녕", [AIMessage(content="안녕하세요.")])
    assert later.state == "SUCCEEDED" and world.outside.text() == "안녕하세요."


@pytest.mark.asyncio
@pytest.mark.parametrize("button", ["전체 선택", "작업 취소"])
async def test_button_of_a_finished_list_is_not_run_as_a_chat(world, button):
    await world.ask_two()
    await world.reply("1")
    row = await world.reply(button, [])
    assert row.state == "FAILED" and "응답할 수 없어요" in world.outside.text()
    assert await world.repo.requests.get_request(world.user_id, row.request_id) is None
    assert len(world.committer.sent) == 1


@pytest.mark.asyncio
async def test_cancelling_after_a_choice_on_the_web_reports_the_real_result(world, monkeypatch):
    await world.ask_two()
    service = world.service([AIMessage(content="웹에서 고른 경험을 정리했어요.")], TWO_CANDIDATES)
    runtime = service.experience.runtime
    cancel = runtime.cancel_waiting

    async def chosen_on_the_web_first(user_id, request_id):
        event = await service.experience.waiting_selection(user_id, request_id)
        result = await service.experience.submit_selection(
            user_id,
            await world.session(),
            request_id,
            SelectionSubmission(
                selection_id=event.selection_id,
                candidate_ids=(event.candidates[0].candidate_id,),
            ),
            ignore,
        )
        assert result.status == "completed"
        return await cancel(user_id, request_id)

    monkeypatch.setattr(runtime, "cancel_waiting", chosen_on_the_web_first)
    await world.send(service, world.request("작업 취소"))
    assert world.outside.text() == "웹에서 고른 경험을 정리했어요."
    assert len(world.committer.sent) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("utterance", ["3", "1, 5", "둘 다 해줘", "이 서비스는 어떻게 써?"])
async def test_other_answers_show_the_list_again_without_running_anything(world, utterance):
    first, _ = await world.ask_two()
    before = await world.repo.requests.get_request(world.user_id, first.request_id)
    row = await world.reply(utterance, [])
    assert row.state == "FAILED" and world.outside.text().startswith(
        "지금은 정리할 경험을 선택하는 중이에요."
    )
    assert "1. 결제 오류를 해결했다.\n2. 검수 업무를 자동화했다." in world.outside.text()
    assert world.model.calls == [] and world.intent.payloads == []
    assert await world.repo.requests.get_request(world.user_id, row.request_id) is None
    # 기다리던 목록과 고르는 시간은 그대로다.
    waiting = await world.repo.requests.get_request(world.user_id, first.request_id)
    assert waiting.status == "running"
    assert waiting.input_meta["selection_offers"] == before.input_meta["selection_offers"]
    assert (await world.reply("1")).state == "SUCCEEDED"


async def make_undelivered_list(world, monkeypatch, reason):
    """번호 목록을 만들었지만 카카오에는 보내지 못한 상태."""
    request = world.request(TWO)
    choose = world.organize(request.request_id)

    async def slow():
        while not world.outside.sent:
            await asyncio.sleep(0.02)
        return await choose()

    with monkeypatch.context() as patch:
        if reason == "notice":
            patch.setattr(config, "INTERIM_MARGIN_SECONDS", 49.8)
        else:
            patch.setattr(world.outside, "delivery", "FAIL")
        steps = [slow if reason == "notice" else choose]
        row = await world.send(world.service(steps, TWO_CANDIDATES), request)
    return request, row


@pytest.mark.asyncio
@pytest.mark.parametrize("reason", ["notice", "send_failed"])
async def test_undelivered_list_fails_the_request_without_saving(world, monkeypatch, reason):
    request, row = await make_undelivered_list(world, monkeypatch, reason)
    assert row.state == "FAILED" and row.complete_notified
    assert [item[1] for item in world.outside.notified] == ["FAILED"]
    failed = await world.repo.requests.get_request(world.user_id, request.request_id)
    assert (failed.status, failed.error["code"]) == ("failed", "selection_undelivered")
    assert failed.retryable and world.committer.sent == []
    if reason == "notice":
        # 답장 주소를 45초 안내에 써서 더 보내지 않는다.
        assert len(world.outside.sent) == 1
    else:
        assert len(world.outside.sent) == 2 and world.outside.text() == (
            "경험 선택 안내를 전달하지 못했어요.\n웹에서 다시 시도해 주세요."
        )
        button = world.outside.sent[-1]["template"]["outputs"][0]["textCard"]["buttons"][0]
        assert button["label"] == "웹에서 다시 시도하기"
        # 안내가 전달됐더라도 목록은 전달되지 않은 것으로 남긴다.
        assert row.delivery_status == "FAIL"

    # 끝난 요청이라 다음 메시지는 새 요청으로 처리한다.
    later = await world.reply("안녕", [AIMessage(content="안녕하세요.")])
    assert later.state == "SUCCEEDED" and world.outside.text() == "안녕하세요."


@pytest.mark.asyncio
async def test_list_that_may_have_been_delivered_keeps_waiting(world):
    world.outside.delivery = "UNKNOWN"
    request, row = await world.ask_two()
    assert (row.state, row.delivery_status) == ("SUCCEEDED", "UNKNOWN")
    waiting = await world.repo.requests.get_request(world.user_id, request.request_id)
    assert waiting.status == "running"


@pytest.mark.asyncio
async def test_undelivered_list_chosen_on_the_web_first_is_not_failed(world, monkeypatch):
    request = world.request(TWO)
    service = world.service(
        [world.organize(request.request_id), AIMessage(content="정리했어요.")], TWO_CANDIDATES
    )

    sent = []

    async def choose_on_the_web(_url, payload):
        sent.append(payload)
        event = await service.experience.waiting_selection(world.user_id, request.request_id)
        await service.experience.submit_selection(
            world.user_id,
            await world.session(),
            request.request_id,
            SelectionSubmission(
                selection_id=event.selection_id,
                candidate_ids=(event.candidates[0].candidate_id,),
            ),
            ignore,
        )
        return "FAIL"

    monkeypatch.setattr(service, "_send", choose_on_the_web)
    row = await world.send(service, request)
    assert row.state == "SUCCEEDED" and len(world.committer.sent) == 1
    assert len(sent) == 1  # 실패하지 않았으므로 실패 안내를 보내지 않는다


@pytest.mark.asyncio
async def test_rejected_result_keeps_the_saved_map_without_a_failure_notice(world):
    world.outside.delivery = "FAIL"
    request = world.request("검수 업무를 자동화했다.")
    service = world.service([world.organize(request.request_id), AIMessage(content="정리했어요.")])
    row = await world.send(service, request)
    assert (row.state, row.delivery_status) == ("SUCCEEDED", "FAIL")
    assert len(world.committer.sent) == 1 and len(world.outside.sent) == 1


@pytest.mark.asyncio
async def test_restart_after_closing_an_undelivered_list_still_reports_failure(world, monkeypatch):
    closed = asyncio.Event()

    async def stuck(*_args, **_kwargs):
        closed.set()
        await asyncio.sleep(60)

    world.outside.delivery = "FAIL"
    request = world.request(TWO)
    service = world.service([world.organize(request.request_id)], TWO_CANDIDATES)
    with monkeypatch.context() as patch:
        patch.setattr(world.store, "publish_state", stuck)
        await service.accept(await world.session(), request)
        await asyncio.wait_for(closed.wait(), 10)
        await service.shutdown()
    before = len(world.outside.sent)

    later = world.service([], TWO_CANDIDATES)
    await later.recover()
    await finish(later)
    assert world.outside.notified == [(request.request_id, "FAILED", "FAIL")]
    assert before == len(world.outside.sent) == 2  # 목록과 실패 안내. 재시작 뒤에는 보내지 않는다


@pytest.mark.asyncio
async def test_failed_notification_of_an_undelivered_list_is_sent_again_as_failed(
    world, monkeypatch
):
    world.outside.accepts = False
    request, _ = await make_undelivered_list(world, monkeypatch, "send_failed")
    later = world.service([])
    await later.recover()
    await finish(later)
    assert [item[1] for item in world.outside.notified] == ["FAILED", "FAILED"]


@pytest.mark.asyncio
async def test_list_retried_on_the_web_is_shown_in_kakao_before_any_answer_counts(
    world, monkeypatch
):
    request, _ = await make_undelivered_list(world, monkeypatch, "notice")
    web = world.service([world.organize(request.request_id)], TWO_CANDIDATES).experience
    await web.run_retry(world.user_id, await world.session(), request.request_id, ignore)
    assert await web.waiting_selection(world.user_id, request.request_id) is not None

    # 카카오에서는 번호를 본 적이 없으므로 고른 것으로 보지 않는다.
    row = await world.reply("1")
    assert row.state == "FAILED" and world.outside.text().startswith("여러 경험을 찾았어요.")
    assert world.committer.sent == []
    assert (await world.reply("1")).state == "SUCCEEDED"
    assert len(world.committer.sent) == 1


@pytest.mark.asyncio
async def test_list_that_expires_while_the_answer_is_read_is_not_called_unconfirmed(
    world, monkeypatch
):
    from features.experience_agent.tools.experience_organize import handler

    monkeypatch.setattr(handler, "SELECTION_TTL", timedelta(seconds=1))
    first, _ = await world.ask_two()

    async def slow_check(_self, _request):
        await asyncio.sleep(1.1)
        await world.expire("ai_experience_request")
        return True

    monkeypatch.setattr(KakaoTurnService, "_was_shown", slow_check)
    row = await world.reply("1, 2", [])
    assert row.state == "FAILED" and world.outside.text().startswith("이전 요청을 정리하고 있어요.")
    assert world.outside.notified[-1] == (row.request_id, "FAILED", "SUCCESS")
    # 닫지 않고 남겨 모든 경험으로 정리되게 한다.
    await organize_expired(world)
    assert await saved_all(world, first)


@pytest.mark.asyncio
async def test_restart_after_choosing_does_not_organize_again(world, monkeypatch):
    first, _ = await world.ask_two()
    chosen = asyncio.Event()

    async def stuck(*_args, **_kwargs):
        chosen.set()
        await asyncio.sleep(60)

    service = world.service([], TWO_CANDIDATES)
    monkeypatch.setattr(service.experience.runtime, "_continue_selection", stuck)
    answer = world.request("1")
    await service.accept(await world.session(), answer)
    await asyncio.wait_for(chosen.wait(), 10)
    await service.shutdown()

    await world.expire("ai_experience_request")
    later = world.service([AIMessage(content="정리했어요.")], TWO_CANDIDATES)
    await later.recover()
    await finish(later)
    assert world.committer.sent == []
    assert world.outside.notified[-1] == (answer.request_id, "FAILED", "SUCCESS")
    stopped = await world.repo.requests.get_request(world.user_id, first.request_id)
    assert stopped.error["code"] == "execution_interrupted"


@pytest.mark.asyncio
async def test_restart_keeps_the_turn_that_made_the_list_successful(world, monkeypatch):
    made = asyncio.Event()

    async def stuck(*_args, **_kwargs):
        made.set()
        await asyncio.sleep(60)

    request = world.request(TWO)
    service = world.service([world.organize(request.request_id)], TWO_CANDIDATES)
    with monkeypatch.context() as patch:
        patch.setattr(world.store, "record_outcome", stuck)
        await service.accept(await world.session(), request)
        await asyncio.wait_for(made.wait(), 10)
        await service.shutdown()

    later = world.service([], TWO_CANDIDATES)
    await later.recover()
    await finish(later)
    assert world.outside.notified == [(request.request_id, "SUCCEEDED", "SUCCESS")]
    assert "1. 결제 오류를 해결했다." in world.outside.text()


@pytest.mark.asyncio
async def test_restart_keeps_an_unclear_answer_free(world, monkeypatch):
    first, _ = await world.ask_two()
    linked = asyncio.Event()

    async def stuck(*_args, **_kwargs):
        linked.set()
        await asyncio.sleep(60)

    service = world.service([], TWO_CANDIDATES)
    answer = world.request("3")
    with monkeypatch.context() as patch:
        patch.setattr(world.store, "record_outcome", stuck)
        await service.accept(await world.session(), answer)
        await asyncio.wait_for(linked.wait(), 10)
        await service.shutdown()

    later = world.service([], TWO_CANDIDATES)
    await later.recover()
    await finish(later)
    assert world.outside.notified[-1] == (answer.request_id, "FAILED", "SUCCESS")
    waiting = await world.repo.requests.get_request(world.user_id, first.request_id)
    assert waiting.status == "running"


async def organize_expired(world):
    """서버가 시간이 지난 선택을 찾아 정리한다."""
    worker = ExpiredSelectionWorker(
        world.service([AIMessage(content="모두 정리했어요.")], TWO_CANDIDATES).experience
    )
    await worker.check()
    while worker._jobs:
        await asyncio.wait_for(asyncio.gather(*worker._jobs.values()), timeout=20)


async def saved_all(world, request):
    row = await world.repo.requests.get_request(world.user_id, request.request_id)
    chosen = row.input_meta.get("selection_result") or {}
    return (
        row.status == "completed"
        and chosen["auto_selected"]
        and len(chosen["selected_candidate_ids"]) == 2
        and [sent["request_id"] for sent in world.committer.sent] == [request.request_id]
    )


@pytest.fixture
def one_second(monkeypatch):
    from features.experience_agent.tools.experience_organize import handler

    monkeypatch.setattr(handler, "SELECTION_TTL", timedelta(seconds=1))


@pytest.mark.asyncio
async def test_unanswered_list_is_saved_and_the_result_stays_on_the_web(world, one_second):
    first, _ = await world.ask_two()
    await asyncio.sleep(1.1)
    await world.expire("ai_experience_request")
    await organize_expired(world)
    assert await saved_all(world, first)
    assert len(world.outside.sent) == 1 and len(world.outside.notified) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("utterance", "text"),
    [
        ("1", "이전 요청을 정리하고 있어요."),
        ("새 경험을 정리해줘", "이전 요청을 정리하고 있어요."),
        ("전체 선택", "지금은 해당 경험 선택 요청에 응답할 수 없어요."),
        ("작업 취소", "지금은 해당 경험 선택 요청에 응답할 수 없어요."),
    ],
)
async def test_message_after_the_time_does_not_stop_saving_everything(
    world, one_second, utterance, text
):
    first, _ = await world.ask_two()
    await asyncio.sleep(1.1)
    await world.expire("ai_experience_request")
    service = world.service([AIMessage(content="모두 정리했어요.")], TWO_CANDIDATES)
    row = await world.send(service, world.request(utterance))
    assert row.state == "FAILED" and world.outside.text().startswith(text)
    assert await world.repo.requests.get_request(world.user_id, row.request_id) is None
    if service.experience._background:
        await asyncio.wait_for(asyncio.gather(*service.experience._background), timeout=20)
    await organize_expired(world)
    assert await saved_all(world, first)


@pytest.mark.asyncio
async def test_list_whose_delivery_is_not_settled_is_never_saved(world, one_second, monkeypatch):
    made = asyncio.Event()

    async def stuck(*_args, **_kwargs):
        made.set()
        await asyncio.sleep(60)

    # 목록을 만들고 카카오에 보내기 전에 서버가 멈췄다.
    request = world.request(TWO, seconds=6)
    service = world.service([world.organize(request.request_id)], TWO_CANDIDATES)
    with monkeypatch.context() as patch:
        patch.setattr(config, "INTERIM_MARGIN_SECONDS", 0)
        patch.setattr(world.store, "record_outcome", stuck)
        await service.accept(await world.session(), request)
        await asyncio.wait_for(made.wait(), 10)
        await service.shutdown()
    await asyncio.sleep(1.1)
    await world.expire("ai_experience_request")
    await organize_expired(world)
    assert world.committer.sent == []

    later = world.service([], TWO_CANDIDATES)
    await later.recover()
    await finish(later)
    await organize_expired(world)
    failed = await world.repo.requests.get_request(world.user_id, request.request_id)
    assert failed.status == "failed" and world.committer.sent == []


WEB_BUSY = (
    "「인턴」 활동을 웹에서 정리하고 있어요.\n"
    "작업이 끝난 뒤 새 내용을 보내 주세요. 다른 활동을 정리하려면 /활동변경을 입력해 주세요."
)


@pytest.mark.asyncio
@pytest.mark.parametrize("utterance", ["1", "전체 선택", "작업 취소", "새 경험을 정리해줘"])
async def test_selection_started_on_the_web_is_left_to_the_web(world, utterance):
    request_id, session = str(uuid.uuid4()), await world.session()
    web = world.service([world.organize(request_id)], TWO_CANDIDATES).experience
    turn = await web.prepare_chat(
        world.user_id, session, request_id, user_message=TWO, view=None, attachment_ids=()
    )
    await web.run_chat(turn, ignore)
    offered = await web.waiting_selection(world.user_id, request_id)
    assert offered is not None

    row = await world.reply(utterance, [])
    assert row.state == "FAILED" and world.outside.text() == WEB_BUSY
    assert world.model.calls == [] and world.committer.sent == []
    assert await world.repo.requests.get_request(world.user_id, row.request_id) is None
    # 웹에서는 하던 선택을 그대로 이어 갈 수 있다.
    assert await web.waiting_selection(world.user_id, request_id) == offered


@pytest.mark.asyncio
async def test_message_during_kakao_work_is_not_blamed_on_the_web(world):
    working = world.request("먼저 보낸 말")
    session = await world.session()
    await world.store.accept(session_id=session, request_hash="h", **working.model_dump())
    await world.repo.requests.claim_request(world.user_id, session, working.request_id, "a" * 64)
    row = await world.reply("정리해줘", [])
    assert row.state == "FAILED" and world.outside.text().startswith("이전 요청을 정리하고 있어요.")


@pytest.mark.asyncio
async def test_message_during_web_work_is_refused_and_refunded(world):
    session = await world.session()
    claim = await world.repo.requests.claim_request(
        world.user_id, session, str(uuid.uuid4()), "a" * 64
    )
    assert claim.request.status == "running"
    row = await world.reply("정리해줘", [])
    assert row.state == "FAILED" and world.outside.text() == WEB_BUSY


@pytest.mark.asyncio
async def test_failure_message_is_delivered(world):
    row = await world.reply("정리해줘", [RuntimeError("모델 오류")])
    assert row.state == "FAILED" and len(world.outside.sent) == 1
    assert world.outside.notified[-1][1] == "FAILED"
    assert world.outside.text() == FAILURE_TEXT
    (button,) = world.outside.sent[0]["template"]["outputs"][0]["textCard"]["buttons"]
    assert button["label"] == "웹에서 다시 시도하기"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("error", "text", "label"),
    [
        (
            ExecutionStoppedError("commit_conflict", "맵이 바뀜"),
            FAILURE_TEXT,
            "웹에서 다시 시도하기",
        ),
        (InvalidRequestError("내부 설명"), FAILURE_TEXT, "웹에서 다시 시도하기"),
        (
            ContextBudgetExceededError(2, 1),
            "한 번에 확인할 내용이 너무 많아요.\n내용을 나눠서 보내 주세요.",
            "웹에서 다시 시도하기",
        ),
        (
            ExecutionStoppedError("activity_deleted", "삭제됨"),
            "선택한 활동을 사용할 수 없어요.\n활동을 다시 선택해 주세요.",
            "활동 다시 선택",
        ),
    ],
)
async def test_failure_text_does_not_show_internal_reasons(world, monkeypatch, error, text, label):
    async def fail(*_args, **_kwargs):
        raise error

    service = world.service([])
    monkeypatch.setattr(service.experience.runtime, "_drive", fail)
    row = await world.send(service, world.request("정리해줘"))
    assert row.state == "FAILED" and world.outside.text() == text
    (button,) = world.outside.sent[0]["template"]["outputs"][0]["textCard"]["buttons"]
    assert button["label"] == label


@pytest.mark.asyncio
async def test_request_stopped_on_the_web_is_not_reported_in_kakao(world):
    request = world.request("검수 업무를 자동화했다.")
    choose = world.organize(request.request_id)

    async def stopped_on_the_web():
        await world.repo.requests.request_cancellation(world.user_id, request.request_id)
        return await choose()

    row = await world.send(world.service([stopped_on_the_web]), request)
    assert row.state == "FAILED" and world.outside.sent == [] and world.committer.sent == []
    assert world.outside.notified == [(request.request_id, "FAILED", "NOT_ATTEMPTED")]


@pytest.mark.asyncio
async def test_unconfirmed_save_is_not_called_success_until_checked(world):
    world.committer = FakeCommitter(commit=httpx.ReadTimeout("유실"), found=RuntimeError("실패"))
    request = world.request("검수 업무를 자동화했다.")
    service = world.service([world.organize(request.request_id), AIMessage(content="정리했어요.")])
    row = await world.send(service, request)
    assert row.state == "COMMIT_UNKNOWN" and world.outside.notified == []
    assert "처리 결과를 확인하고 있어요" in world.outside.text()

    world.committer = FakeCommitter(found=True)
    await world.expire("ai_experience_request")
    later = world.service([])
    await later.recover()
    await finish(later)
    assert (await world.store.get(request.request_id)).state == "SUCCEEDED"
    assert world.outside.notified == [(request.request_id, "SUCCEEDED", "SUCCESS")]
    assert world.committer.sent == [] and len(world.outside.sent) == 1


@contextmanager
def saved_before_channel():
    """요청의 채널을 남기지 않던 이전 서버처럼 저장한다."""
    dump = AgentState.checkpoint_values

    def without_channel(state):
        values = dump(state)
        values["request"].pop("channel")
        return values

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(AgentState, "checkpoint_values", without_channel)
        yield


@pytest.mark.asyncio
async def test_save_started_before_an_update_is_settled_after_it(world):
    world.committer = FakeCommitter(commit=httpx.ReadTimeout("유실"), found=RuntimeError("실패"))
    request = world.request("검수 업무를 자동화했다.")
    service = world.service([world.organize(request.request_id), AIMessage(content="정리했어요.")])
    with saved_before_channel():
        row = await world.send(service, request)
    assert row.state == "COMMIT_UNKNOWN"

    world.committer = FakeCommitter(found=True)
    await world.expire("ai_experience_request")
    later = world.service([])
    await later.recover()
    await finish(later)
    assert (await world.store.get(request.request_id)).state == "SUCCEEDED"
    assert world.committer.sent == []


@pytest.mark.asyncio
async def test_list_sent_before_an_update_can_be_answered_after_it(world):
    with saved_before_channel():
        await world.ask_two()
    row = await world.reply("1")
    assert row.state == "SUCCEEDED" and len(world.committer.sent) == 1


@pytest.mark.asyncio
async def test_restart_never_runs_a_started_request_again(world):
    request = world.request("검수 업무를 자동화했다.")
    started = asyncio.Event()

    async def stuck():
        started.set()
        await asyncio.sleep(60)

    service = world.service([stuck])
    await service.accept(await world.session(), request)
    await asyncio.wait_for(started.wait(), 10)
    await service.shutdown()

    # 다시 켜지면 바로 이어받아 안내를 보내고, 실행권이 끝나면 실패로 정리해 사용량을 돌려준다.
    later = world.service([])
    await later.recover()
    await finish(later)
    assert "아직 정리 중이에요" in world.outside.text() and world.outside.notified == []
    await world.expire("ai_experience_request")
    await later.recover()
    await finish(later)
    assert world.outside.notified == [(request.request_id, "FAILED", "SUCCESS")]
    assert len(world.outside.sent) == 1 and world.committer.sent == []


@pytest.mark.asyncio
@pytest.mark.parametrize(("seconds", "outcome"), [(50, "SUCCEEDED"), (3, "FAILED")])
async def test_accepted_but_not_started_request_runs_only_in_time(world, seconds, outcome):
    request = world.request("안녕?", seconds=seconds)
    await world.store.accept(
        session_id=await world.session(), request_hash="h", **request.model_dump()
    )
    service = world.service([AIMessage(content="안녕하세요.")])
    await asyncio.gather(service.recover(), service.recover())
    await finish(service)
    assert (await world.store.get(request.request_id)).state == outcome
    assert len(world.outside.sent) == 1


@pytest.mark.asyncio
async def test_two_servers_run_one_request_once(world):
    request = world.request("안녕?")
    await world.store.accept(
        session_id=await world.session(), request_hash="h", **request.model_dump()
    )
    servers = [world.service([AIMessage(content="안녕하세요.")]) for _ in range(2)]
    await asyncio.gather(*(server.recover() for server in servers))
    await asyncio.gather(*(finish(server) for server in servers))
    assert len(world.outside.sent) == 1 and len(world.outside.notified) == 1


@pytest.mark.asyncio
async def test_failed_notification_is_sent_again_without_a_second_answer(world):
    world.outside.accepts = False
    service = world.service([AIMessage(content="안녕하세요.")])
    row = await world.send(service, world.request("안녕?"))
    assert row.state == "SUCCEEDED" and not row.complete_notified
    world.outside.accepts = True
    await service.recover()
    await finish(service)
    assert (await world.store.get(row.request_id)).complete_notified
    assert len(world.outside.sent) == 1 and len(world.outside.notified) == 2
