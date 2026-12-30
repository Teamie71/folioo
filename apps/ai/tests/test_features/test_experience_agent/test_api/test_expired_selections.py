"""프로그램 설명: 고르지 않고 시간이 지난 경험 선택의 자동 정리 검증

작성자: 최진혁
최초 작성일: 2026.12.30
"""

import asyncio
from datetime import timedelta
from types import SimpleNamespace
from uuid import UUID

import pytest
from langchain_core.messages import AIMessage

from features.experience_agent.api import expired_selections
from features.experience_agent.api.expired_selections import ExpiredSelectionWorker
from features.experience_agent.tools.experience_organize import handler
from tests.test_features.test_experience_agent.test_agent.test_agent_commit import FakeCommitter
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import new_turn
from tests.test_features.test_experience_agent.test_api.test_service_events import (
    expire,
    organize_call,
    service_for,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_selection.test_selection_resume import (
    TWO,
    Organized,
)

PAIR = ("결제 오류를 해결했다.", "검수 업무를 자동화했다.")


async def ignore(event):
    """화면으로 보내는 이벤트는 쓰지 않는다."""


async def finish(worker):
    while worker._jobs:
        await asyncio.wait_for(asyncio.gather(*worker._jobs.values()), timeout=20)


async def ask(repo, user_id, saver, committer, *, answers=("모두 정리했어요.",)):
    """경험이 둘인 메시지를 보내 선택을 기다리는 상태로 만든다."""
    turn = await new_turn(repo, user_id, TWO)
    responses = [organize_call(repo, user_id, turn), *(AIMessage(content=a) for a in answers)]
    service = service_for(
        repo, user_id, saver, Candidates(*PAIR), Organized(), responses, committer
    )
    await service.run_chat(turn, ignore)
    return turn, service


@pytest.fixture
def one_second(monkeypatch):
    monkeypatch.setattr(handler, "SELECTION_TTL", timedelta(seconds=1))


@pytest.mark.asyncio
async def test_every_experience_is_saved_without_anyone_opening_the_page(
    open_saver, repo, user_id, one_second
):
    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        turn, service = await ask(repo, user_id, saver, committer)
        await asyncio.sleep(1.1)
        await expire(repo, user_id, turn.request_id)
        # 두 서버가 함께 찾아도 한 번만 저장한다.
        workers = ExpiredSelectionWorker(service), ExpiredSelectionWorker(service)
        await asyncio.gather(*(worker.check() for worker in workers))
        for worker in workers:
            await finish(worker)
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    chosen = row.input_meta["selection_result"]
    assert row.status == "completed" and len(committer.sent) == 1
    assert chosen["auto_selected"] and len(chosen["selected_candidate_ids"]) == 2


@pytest.mark.asyncio
async def test_choice_with_time_left_is_not_touched(open_saver, repo, user_id):
    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        turn, service = await ask(repo, user_id, saver, committer)
        await expire(repo, user_id, turn.request_id)
        worker = ExpiredSelectionWorker(service)
        await worker.check()
        await finish(worker)
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    assert row.status == "running" and committer.sent == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("change", "found"),
    [
        ("lease_expires_at = now() - interval '23 hours'", True),
        ("lease_expires_at = now() - interval '25 hours'", False),
        ("lease_expires_at = now() + interval '1 minute'", False),
        ("input_meta = input_meta || '{\"selection_submission\": {}}'", False),
        ("input_meta = input_meta - 'active_selection_id'", False),
    ],
)
async def test_only_recent_unanswered_choices_are_found(open_saver, repo, user_id, change, found):
    async with open_saver() as (_, saver):
        turn, _ = await ask(repo, user_id, saver, FakeCommitter())
    await expire(repo, user_id, turn.request_id)
    await repo.requests._pool.execute(
        f"UPDATE ai_experience_request SET {change} WHERE request_id = $1",
        UUID(str(turn.request_id)),
    )
    listed = await repo.requests.list_expired_selections(limit=1000)
    assert ((user_id, str(turn.request_id)) in listed) == found


@pytest.mark.asyncio
async def test_new_chat_after_the_time_does_not_throw_the_choice_away(
    open_saver, repo, user_id, one_second
):
    committer = FakeCommitter()
    async with open_saver() as (_, saver):
        turn, service = await ask(repo, user_id, saver, committer)
        await asyncio.sleep(1.1)
        await expire(repo, user_id, turn.request_id)
        result = await service.run_chat(await new_turn(repo, user_id, "다른 이야기"), ignore)
        assert result.status == "running"
        await asyncio.wait_for(asyncio.gather(*service._background), timeout=20)
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    assert row.status == "completed" and len(committer.sent) == 1


@pytest.mark.asyncio
async def test_worker_limits_how_many_run_together(monkeypatch):
    waiting, started = asyncio.Event(), []

    class Requests:
        async def list_expired_selections(self, *, limit):
            left = [("1", str(n)) for n in range(5) if str(n) not in started]
            return left[:limit]

    class Service:
        repository = SimpleNamespace(requests=Requests())

        async def settle_request(self, user_id, request_id):
            started.append(request_id)
            await waiting.wait()
            raise RuntimeError("하나가 실패해도 계속한다")

    worker = ExpiredSelectionWorker(Service())
    for _ in range(3):
        await worker.check()
        await asyncio.sleep(0)
    assert len(started) == expired_selections.MAX_RUNNING
    waiting.set()
    await finish(worker)
    await worker.check()
    await finish(worker)
    assert len(started) == 5


@pytest.mark.asyncio
async def test_stopped_server_leaves_the_choice_for_the_next_one(
    open_saver, repo, user_id, one_second, monkeypatch
):
    committer, began = FakeCommitter(), asyncio.Event()

    async def stuck(*_args, **_kwargs):
        began.set()
        await asyncio.sleep(60)

    async with open_saver() as (_, saver):
        turn, service = await ask(repo, user_id, saver, committer)
        await asyncio.sleep(1.1)
        await expire(repo, user_id, turn.request_id)
        worker = ExpiredSelectionWorker(service)
        with monkeypatch.context() as patch:
            patch.setattr(service.runtime, "_continue_selection", stuck)
            worker.start()
            await asyncio.wait_for(began.wait(), 10)
            await worker.shutdown()
        assert not worker._jobs and committer.sent == []

        await expire(repo, user_id, turn.request_id)
        later = ExpiredSelectionWorker(service)
        await later.check()
        await finish(later)
    row = await repo.requests.get_request(user_id, str(turn.request_id))
    assert row.status == "completed" and len(committer.sent) == 1
