"""프로그램 설명: requests 저장소의 실제 PostgreSQL 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | 요청·실행권 보호 테스트 분리 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 옛 화면 설정의 DB 조회 회귀 검증 및 30일 삭제 전용 테스트 정리 |
| 2026.12.21 | 최진혁 | 재시도 가능 실패의 24시간 재시도 기한, 재시도 확보는 한 번만·선택 기록 초기화 검증 [FO-252] |
"""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.requests import ClaimOutcome, LeaseRenewer

from .storage_helpers import HASH_A, HASH_B, claim, complete, fail, new_request_id


@pytest.mark.asyncio
async def test_claim_creates_running_request(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")

    result = await repo.requests.claim_request(
        user_id, session.session_id, new_request_id(), HASH_A
    )

    assert result.outcome is ClaimOutcome.CLAIMED
    assert result.request.status == "running"
    assert result.request.lease_expires_at is not None


@pytest.mark.asyncio
async def test_second_running_request_is_busy(repo, user_id):
    """세션당 running 은 1건이다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    await repo.requests.claim_request(user_id, session.session_id, new_request_id(), HASH_A)

    result = await repo.requests.claim_request(
        user_id, session.session_id, new_request_id(), HASH_B
    )

    assert result.outcome is ClaimOutcome.SESSION_BUSY


@pytest.mark.asyncio
async def test_concurrent_claims_only_one_wins(repo, user_id):
    """여러 worker가 같은 세션을 동시에 잡으면 하나만 성공한다.

    partial unique index 가 두 번째 INSERT 를 막는다.
    """
    session = await repo.sessions.get_or_create_session(user_id, "200")

    results = await asyncio.gather(
        *[
            repo.requests.claim_request(user_id, session.session_id, new_request_id(), HASH_A)
            for _ in range(8)
        ]
    )

    claimed = [r for r in results if r.outcome is ClaimOutcome.CLAIMED]
    busy = [r for r in results if r.outcome is ClaimOutcome.SESSION_BUSY]
    assert len(claimed) == 1
    assert len(busy) == 7


@pytest.mark.asyncio
async def test_same_request_same_hash_while_running_is_busy(repo, user_id):
    """같은 요청에 stream 을 두 번 붙이면 409 다 (명세 2-5)."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    result = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    assert result.outcome is ClaimOutcome.SESSION_BUSY


@pytest.mark.asyncio
async def test_same_request_same_hash_completed_replays(repo, user_id):
    """완료된 요청은 저장 결과를 재전송한다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    await complete(repo, user_id, request_id, result={"map_version": 43})

    result = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    assert result.outcome is ClaimOutcome.REPLAY
    assert result.request.result == {"map_version": 43}


@pytest.mark.asyncio
async def test_fallback_completed_request_replays_its_message(repo, user_id):
    """result·suggestion이 없는 fallback 완료 요청도 안내 문구를 재전송한다.

    실제로 지적된 문제다 — fallback 응답은 result·suggestion을 남기지 않아,
    이 컬럼이 없던 시절에는 재연결·멱등 재생 시 안내 문구 없이
    `processing_started → processing_complete`만 갔다.
    """
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    await complete(repo, user_id, request_id, fallback_message="지금은 도와드릴 수 없어요.")

    result = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    assert result.outcome is ClaimOutcome.REPLAY
    assert result.request.result is None
    assert result.request.suggestion is None
    assert result.request.fallback_message == "지금은 도와드릴 수 없어요."


@pytest.mark.asyncio
async def test_same_request_different_hash_conflicts(repo, user_id):
    """같은 request_id 에 다른 입력은 idempotency_key_reused 다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    await complete(repo, user_id, request_id)

    result = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_B)

    assert result.outcome is ClaimOutcome.HASH_MISMATCH


@pytest.mark.asyncio
async def test_failed_request_is_not_automatically_restarted(repo, user_id):
    """동일한 실패 요청을 새 요청처럼 다시 실행하지 않는다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    await fail(repo, user_id, request_id, error={"code": "llm_error"})

    result = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    assert result.outcome is ClaimOutcome.RETRY_REQUIRED


@pytest.mark.asyncio
async def test_mark_completed_clears_lease(repo, user_id):
    """완료된 요청은 만료 정리 대상이 아니다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    row = await complete(
        repo, user_id, request_id, result={"map_version": 43}, committed_version=43
    )

    assert row.status == "completed"
    assert row.lease_expires_at is None
    assert row.committed_version == 43
    assert row.retryable is False


@pytest.mark.asyncio
async def test_mark_failed_does_not_apply_legacy_retry_ttl(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    row = await fail(repo, user_id, request_id, failed_node="refine")

    assert row.status == "failed"
    assert row.retryable is False
    assert row.retry_expires_at is None
    assert row.failed_node == "refine"
    assert row.error == {"code": "llm_error"}


@pytest.mark.asyncio
async def test_non_retryable_failure_has_no_ttl(repo, user_id):
    """db_constraint_violation 처럼 재시도해도 같은 결과면 버튼을 주지 않는다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    row = await fail(
        repo, user_id, request_id, error={"code": "db_constraint_violation"}, retryable=False
    )

    assert row.retryable is False
    assert row.retry_expires_at is None


@pytest.mark.asyncio
async def test_get_request_blocks_other_user(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)

    assert await repo.requests.get_request(user_id, request_id) is not None
    assert await repo.requests.get_request(str(int(user_id) + 1), request_id) is None


@pytest.mark.asyncio
async def test_get_latest_request(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    first = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, first, HASH_A)
    await complete(repo, user_id, first)
    second = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, second, HASH_B)

    assert (
        await repo.requests.get_latest_request(user_id, session.session_id)
    ).request_id == second


@pytest.mark.asyncio
async def test_renew_lease_extends(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    claimed = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    before = claimed.request.lease_expires_at
    token = claimed.request.owner_token

    assert (await repo.requests.renew_request_lease(user_id, request_id, token))[0] is True
    assert (await repo.requests.get_request(user_id, request_id)).lease_expires_at >= before


@pytest.mark.asyncio
async def test_renew_lease_fails_when_not_running(repo, user_id):
    """완료된 요청의 lease 는 갱신되지 않는다. 호출자는 실행을 멈춰야 한다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    token = await claim(repo, user_id, session.session_id, request_id)
    await complete(repo, user_id, request_id)

    assert (await repo.requests.renew_request_lease(user_id, request_id, token))[0] is False


@pytest.mark.asyncio
async def test_renew_lease_fails_for_other_user(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    token = await claim(repo, user_id, session.session_id, request_id)

    assert (await repo.requests.renew_request_lease(str(int(user_id) + 1), request_id, token))[
        0
    ] is False


@pytest.mark.asyncio
async def test_expired_lease_is_not_directly_failed_by_claim(clean_db, user_id):
    """Repository claim은 메인 서버 확인 없이 만료 요청을 실패시키지 않는다."""
    repo = ExperienceRepository(clean_db, lease_seconds=300)
    session = await repo.sessions.get_or_create_session(user_id, "200")
    stale_request = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, stale_request, HASH_A)
    await clean_db.execute(
        "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' "
        "WHERE user_id=$1 AND request_id=$2",
        int(user_id),
        uuid.UUID(stale_request),
    )

    result = await repo.requests.claim_request(
        user_id, session.session_id, new_request_id(), HASH_B
    )

    assert result.outcome is ClaimOutcome.SESSION_BUSY
    stale = await repo.requests.get_request(user_id, stale_request)
    assert stale.status == "running"


@pytest.mark.asyncio
async def test_lease_renewer_signals_loss(clean_db, user_id):
    """lease 를 잃으면 lost 이벤트가 켜진다. 호출자가 실행을 취소한다."""
    repo = ExperienceRepository(clean_db, lease_seconds=300)
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    token = await claim(repo, user_id, session.session_id, request_id)

    async with LeaseRenewer(
        repo.requests, user_id, request_id, owner_token=token, interval_seconds=0.05
    ) as renewer:
        await asyncio.sleep(0.15)
        assert not renewer.lost.is_set()

        # 다른 경로가 요청을 끝내면 우리 lease 는 사라진다.
        await complete(repo, user_id, request_id)
        await asyncio.wait_for(renewer.lost.wait(), timeout=2)


@pytest.mark.asyncio
async def test_lease_renewer_signals_cancellation(clean_db, user_id):
    """작업 중지 요청(2026-09-20)은 lease 갱신 주기에 얹혀 cancelled 로 알려진다."""
    repo = ExperienceRepository(clean_db, lease_seconds=300)
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    token = await claim(repo, user_id, session.session_id, request_id)

    async with LeaseRenewer(
        repo.requests, user_id, request_id, owner_token=token, interval_seconds=0.05
    ) as renewer:
        await asyncio.sleep(0.15)
        assert not renewer.cancelled.is_set()

        assert await repo.requests.request_cancellation(user_id, request_id) is True
        await asyncio.wait_for(renewer.cancelled.wait(), timeout=2)
        assert not renewer.lost.is_set()


@pytest.mark.asyncio
async def test_request_cancellation_ignores_finished_request(repo, user_id):
    """이미 끝난 요청에는 중지를 세우지 않는다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await claim(repo, user_id, session.session_id, request_id)
    await complete(repo, user_id, request_id)

    assert await repo.requests.request_cancellation(user_id, request_id) is False


@pytest.mark.asyncio
async def test_completed_request_cannot_be_overwritten(repo, user_id):
    """lease 를 잃은 옛 worker 가 완료된 요청을 실패로 되돌리지 못한다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    claimed = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    token = claimed.request.owner_token
    await complete(repo, user_id, request_id, result={"map_version": 43})

    overwritten = await repo.requests.mark_request_failed(
        user_id, request_id, error={"code": "llm_error"}, owner_token=token
    )

    assert overwritten is None
    assert (await repo.requests.get_request(user_id, request_id)).status == "completed"


@pytest.mark.asyncio
async def test_stale_token_cannot_renew_or_finish(repo, clean_db, user_id):
    """실행권 주인이 바뀌면 이전 worker의 쓰기가 전부 무시된다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    first = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    stale_token = first.request.owner_token
    fresh_token = str(uuid.uuid4())
    await clean_db.execute(
        "UPDATE ai_experience_request SET owner_token=$2 WHERE user_id=$1 AND request_id=$3",
        int(user_id),
        uuid.UUID(fresh_token),
        uuid.UUID(request_id),
    )

    assert (await repo.requests.renew_request_lease(user_id, request_id, stale_token))[0] is False
    assert (
        await repo.requests.mark_request_completed(
            user_id, request_id, result={"map_version": 1}, owner_token=stale_token
        )
        is None
    )
    assert (
        await repo.requests.mark_request_failed(
            user_id, request_id, error={"code": "llm_error"}, owner_token=stale_token
        )
        is None
    )

    # 현재 주인은 정상적으로 쓸 수 있다.
    assert (await repo.requests.renew_request_lease(user_id, request_id, fresh_token))[0] is True
    assert (
        await repo.requests.mark_request_completed(
            user_id, request_id, result={"map_version": 43}, owner_token=fresh_token
        )
        is not None
    )


@pytest.mark.asyncio
async def test_state_change_requires_owner_token(repo, user_id):
    """token 없이 상태를 바꾸려 하면 거부한다.

    선택 인자로 두면 호출부가 실수로 빠뜨려도 테스트가 통과하고, 운영에서만
    남의 결과를 덮는다.
    """
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    await claim(repo, user_id, session.session_id, request_id)

    for empty in (None, ""):
        with pytest.raises(ValueError, match="owner_token"):
            await repo.requests.renew_request_lease(user_id, request_id, empty)
        with pytest.raises(ValueError, match="owner_token"):
            await repo.requests.mark_request_completed(user_id, request_id, owner_token=empty)
        with pytest.raises(ValueError, match="owner_token"):
            await repo.requests.mark_request_failed(
                user_id, request_id, error={"code": "x"}, owner_token=empty
            )

    # 요청은 그대로 running 이다.
    assert (await repo.requests.get_request(user_id, request_id)).status == "running"


@pytest.mark.asyncio
async def test_null_owner_token_row_cannot_be_finished(repo, clean_db, user_id):
    """`owner_token` 이 NULL 인 행은 아무도 완료·실패시킬 수 없다.

    migration 이 컬럼을 nullable 로 추가하면 기존 `running` 행의 token 이
    NULL 이다. 그 행이 **검사를 우회하면 안 된다** — 어떤 token 으로도 맞지
    않아 잠기고, 만료 정리가 회수한다.
    """
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    token = await claim(repo, user_id, session.session_id, request_id)
    await clean_db.execute(
        "UPDATE ai_experience_request SET owner_token = NULL WHERE user_id = $1", int(user_id)
    )

    assert (await repo.requests.renew_request_lease(user_id, request_id, token))[0] is False
    assert (
        await repo.requests.mark_request_completed(user_id, request_id, owner_token=token) is None
    )
    assert (
        await repo.requests.mark_request_failed(
            user_id, request_id, error={"code": "x"}, owner_token=token
        )
        is None
    )
    assert (await repo.requests.get_request(user_id, request_id)).status == "running"


@pytest.mark.asyncio
async def test_same_request_id_cannot_replay_from_another_activity(repo, user_id):
    a = await repo.sessions.get_or_create_session(user_id, "200")
    b = await repo.sessions.get_or_create_session(user_id, "201")
    rid = new_request_id()
    await repo.requests.claim_request(user_id, a.session_id, rid, HASH_A)
    await complete(repo, user_id, rid, result={"map_version": 43})
    before = await repo.requests.get_request(user_id, rid)
    duplicate = await repo.requests.claim_request(user_id, b.session_id, rid, HASH_A)
    assert duplicate.outcome is ClaimOutcome.HASH_MISMATCH
    assert duplicate.request is None
    assert await repo.requests.get_request(user_id, rid) == before


@pytest.mark.asyncio
@pytest.mark.parametrize("foreign_session", [False, True])
async def test_claim_requires_an_owned_session(repo, user_id, foreign_session):
    if foreign_session:
        session = await repo.sessions.get_or_create_session(str(int(user_id) + 1), "200")
        sid = session.session_id
    else:
        sid = str(uuid.uuid4())
    rid = new_request_id()
    with pytest.raises(SessionNotFoundError):
        await repo.requests.claim_request(user_id, sid, rid, HASH_A)
    assert await repo.requests.get_request(user_id, rid) is None


@pytest.mark.asyncio
async def test_concurrent_same_request_is_claimed_once(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    results = await asyncio.gather(
        *[repo.requests.claim_request(user_id, session.session_id, rid, HASH_A) for _ in range(8)]
    )
    assert sum(r.outcome is ClaimOutcome.CLAIMED for r in results) == 1
    assert sum(r.outcome is ClaimOutcome.SESSION_BUSY for r in results) == 7
    assert len({r.request.owner_token for r in results}) == 1


@pytest.mark.asyncio
async def test_concurrent_same_id_with_different_input_conflicts(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    results = await asyncio.gather(
        *[
            repo.requests.claim_request(user_id, session.session_id, rid, value)
            for value in (HASH_A, HASH_B)
        ]
    )
    assert {r.outcome for r in results} == {ClaimOutcome.CLAIMED, ClaimOutcome.HASH_MISMATCH}


@pytest.mark.asyncio
async def test_new_request_does_not_rewrite_previous_failure(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    previous = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, previous, HASH_A)
    await fail(repo, user_id, previous, retryable=True)
    before = await repo.requests.get_request(user_id, previous)
    # 재시도 가능한 실패에는 24시간 재시도 기한이 붙는다.
    window = before.retry_expires_at - datetime.now(UTC)
    assert before.retryable and timedelta(hours=23) < window <= timedelta(hours=24, minutes=1)
    await repo.requests.claim_request(user_id, session.session_id, new_request_id(), HASH_B)
    assert await repo.requests.get_request(user_id, previous) == before


@pytest.mark.asyncio
async def test_retry_reopens_failed_request_only_once(repo, clean_db, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    await repo.requests.claim_request(user_id, session.session_id, rid, HASH_A)
    await fail(repo, user_id, rid, retryable=True)
    await clean_db.execute(
        "UPDATE ai_experience_request SET input_meta=input_meta || "
        """'{"selection_submission": {}, "selection_offers": {}, "failed_attachment_ids": ["x"]}'"""
        "::jsonb WHERE request_id=$1",
        uuid.UUID(rid),
    )
    first, second = await asyncio.gather(
        repo.requests.reopen_for_retry(user_id, session.session_id, rid),
        repo.requests.reopen_for_retry(user_id, session.session_id, rid),
    )
    reopened = [row for row in (first, second) if row is not None]
    assert len(reopened) == 1
    row = reopened[0]
    assert row.status == "running" and row.owner_token and row.error is None
    assert not {"selection_submission", "selection_offers", "failed_attachment_ids"} & set(
        row.input_meta
    )
    assert row.input_meta["retry_count"] == 1
    attachment_id = str(uuid.uuid4())
    await repo.requests.record_failed_attachments(user_id, rid, [attachment_id], retry_count=0)
    row = await repo.requests.get_request(user_id, rid)
    assert "failed_attachment_ids" not in row.input_meta
    await repo.requests.record_failed_attachments(user_id, rid, [attachment_id], retry_count=1)
    row = await repo.requests.get_request(user_id, rid)
    assert row.input_meta["failed_attachment_ids"] == [attachment_id]


@pytest.mark.asyncio
@pytest.mark.parametrize("operation", ["renew", "complete", "fail"])
async def test_expired_owner_cannot_write_and_is_not_automatically_failed(
    repo, clean_db, user_id, operation
):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    token = await claim(repo, user_id, session.session_id, rid)
    await clean_db.execute(
        "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' "
        "WHERE user_id=$1 AND request_id=$2",
        int(user_id),
        uuid.UUID(rid),
    )
    before = await repo.requests.get_request(user_id, rid)
    if operation == "renew":
        assert await repo.requests.renew_request_lease(user_id, rid, token) == (False, False)
    elif operation == "complete":
        assert await repo.requests.mark_request_completed(user_id, rid, owner_token=token) is None
    else:
        assert (
            await repo.requests.mark_request_failed(
                user_id, rid, error={"code": "late"}, owner_token=token
            )
            is None
        )
    after = await repo.requests.get_request(user_id, rid)
    assert after == before and after.status == "running"


@pytest.mark.asyncio
async def test_cancelled_request_cannot_complete_and_can_be_closed_as_failed(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    token = await claim(repo, user_id, session.session_id, rid)
    assert await repo.requests.request_cancellation(user_id, rid)
    before = await repo.requests.get_request(user_id, rid)
    assert before.cancel_requested
    assert (
        await repo.requests.mark_request_completed(
            user_id, rid, owner_token=token, result={"map_version": 5}
        )
        is None
    )
    assert await repo.requests.get_request(user_id, rid) == before
    closed = await repo.requests.mark_request_failed(
        user_id, rid, owner_token=token, error={"code": "cancelled"}
    )
    assert closed.status == "failed" and closed.cancel_requested and not closed.retryable


@pytest.mark.asyncio
@pytest.mark.parametrize("operation", ["complete", "fail"])
async def test_other_user_cannot_finish_request_even_with_owner_token(repo, user_id, operation):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    token = await claim(repo, user_id, session.session_id, rid)
    other = str(int(user_id) + 1)
    before = await repo.requests.get_request(user_id, rid)
    if operation == "complete":
        assert await repo.requests.mark_request_completed(other, rid, owner_token=token) is None
    else:
        assert (
            await repo.requests.mark_request_failed(
                other, rid, owner_token=token, error={"code": "wrong-user"}
            )
            is None
        )
    assert await repo.requests.get_request(user_id, rid) == before


@pytest.mark.asyncio
async def test_other_user_cannot_cancel_request(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    rid = new_request_id()
    await claim(repo, user_id, session.session_id, rid)
    assert not await repo.requests.request_cancellation(str(int(user_id) + 1), rid)
    assert not (await repo.requests.get_request(user_id, rid)).cancel_requested


@pytest.mark.asyncio
async def test_selection_claim_records_one_submission_and_allows_expired_retry(
    repo, user_id, clean_db
):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    claimed = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    owner = claimed.request.owner_token
    assert await repo.requests.set_base_versions(
        user_id, request_id, owner_token=owner, map_version=1, activity_version=3
    )
    selection_id = uuid.uuid4()
    params = dict(
        user_id=user_id,
        session_id=session.session_id,
        request_id=request_id,
        request_hash=HASH_A,
        activity_id="200",
        activity_version=3,
        selection_id=selection_id,
        checkpoint_id="checkpoint-original",
        selection_fingerprint="a" * 64,
        selection_expires_at=datetime.now(UTC) + timedelta(minutes=5),
        candidate_ids=("a", "b"),
        expected_owner=owner,
    )
    assert await repo.requests.record_selection_offer(
        user_id,
        session.session_id,
        request_id,
        request_hash=HASH_A,
        activity_id="200",
        activity_version=3,
        selection_id=selection_id,
        fingerprint="a" * 64,
        expires_at=params["selection_expires_at"],
        expected_active_id=None,
    )
    assert (
        await repo.requests.claim_selection_submission(
            **{**params, "selection_expires_at": datetime.now(UTC) - timedelta(seconds=1)}
        )
        is None
    )
    results = await asyncio.gather(
        *(repo.requests.claim_selection_submission(**params) for _ in range(3))
    )
    winners = [row for row in results if row is not None]
    assert len(winners) == 1
    new_owner = winners[0].owner_token
    assert winners[0].input_meta["selection_submission"] == {
        "selection_id": str(selection_id),
        "candidate_ids": ["a", "b"],
        "checkpoint_id": "checkpoint-original",
        "fingerprint": "a" * 64,
    }
    assert (
        await repo.requests.claim_selection_submission(**{**params, "expected_owner": new_owner})
        is None
    )
    await clean_db.execute(
        "UPDATE ai_experience_request SET lease_expires_at=now()-interval '1 second' WHERE user_id=$1 AND request_id=$2",
        int(user_id),
        uuid.UUID(request_id),
    )
    assert (
        await repo.requests.claim_selection_submission(
            **{**params, "expected_owner": new_owner, "candidate_ids": ("b",)}
        )
        is None
    )
    assert (
        await repo.requests.claim_selection_submission(
            **{**params, "expected_owner": new_owner, "checkpoint_id": "checkpoint-changed"}
        )
        is None
    )
    retry = await repo.requests.claim_selection_submission(
        **{
            **params,
            "expected_owner": new_owner,
            "candidate_ids": ("b", "a"),
            "selection_expires_at": datetime.now(UTC) - timedelta(seconds=1),
        }
    )
    assert retry is not None and retry.owner_token != new_owner
    assert (
        await repo.requests.claim_selection_submission(**{**params, "expected_owner": new_owner})
        is None
    )


@pytest.mark.asyncio
async def test_selection_offer_is_immutable_under_concurrent_writes(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    claimed = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    assert await repo.requests.set_base_versions(
        user_id,
        request_id,
        owner_token=claimed.request.owner_token,
        map_version=1,
        activity_version=3,
    )
    selection_id = uuid.uuid4()
    expires = datetime.now(UTC) + timedelta(minutes=5)

    async def offer(digest, identifier=selection_id, expected=None):
        return await repo.requests.record_selection_offer(
            user_id,
            session.session_id,
            request_id,
            request_hash=HASH_A,
            activity_id="200",
            activity_version=3,
            selection_id=identifier,
            fingerprint=digest,
            expires_at=expires,
            expected_active_id=expected,
        )

    results = await asyncio.gather(offer("a" * 64), offer("b" * 64))
    assert sorted(results) == [False, True]
    winner = "a" * 64 if results[0] else "b" * 64
    loser = "b" * 64 if results[0] else "a" * 64
    assert await offer(winner, expected=str(selection_id))
    assert not await offer(loser, expected=str(selection_id))
    new_id = uuid.uuid4()
    assert await offer(loser, new_id, expected=str(selection_id))
    assert not await offer(winner, expected=str(new_id))
    assert not await offer(loser, expected=str(new_id))


@pytest.mark.asyncio
async def test_concurrent_different_selection_offers_cannot_overwrite_each_other(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()
    claimed = await repo.requests.claim_request(user_id, session.session_id, request_id, HASH_A)
    assert await repo.requests.set_base_versions(
        user_id,
        request_id,
        owner_token=claimed.request.owner_token,
        map_version=1,
        activity_version=3,
    )
    ids = [uuid.uuid4(), uuid.uuid4()]

    async def offer(identifier):
        return await repo.requests.record_selection_offer(
            user_id,
            session.session_id,
            request_id,
            request_hash=HASH_A,
            activity_id="200",
            activity_version=3,
            selection_id=identifier,
            fingerprint="a" * 64,
            expires_at=datetime.now(UTC) + timedelta(minutes=2),
            expected_active_id=None,
        )

    results = await asyncio.gather(*(offer(identifier) for identifier in ids))
    assert sorted(results) == [False, True]
    row = await repo.requests.get_request(user_id, request_id)
    assert row.input_meta["active_selection_id"] == str(ids[results.index(True)])
    assert len(row.input_meta["selection_offers"]) == 1
