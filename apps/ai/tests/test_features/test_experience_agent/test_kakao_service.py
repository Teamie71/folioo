"""프로그램 설명: 카카오 접수 차단 및 기존 상태 조회 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-5: 카카오 검증을 신규 채널·저장소 참조로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 인증 기반과 분리된 세션·대화·요청 저장소를 사용하도록 연결 |
| 2026.12.15 | 최진혁 | FO-245: 실행 차단·기존 상태 조회 및 사용량 복구 제거 검증 |
"""

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from features.experience_agent.channels.kakao.schemas import KakaoTurnRequest
from features.experience_agent.channels.kakao.service import KakaoTurnService
from features.experience_agent.errors import AgentUnavailableError


@pytest.mark.asyncio
async def test_unavailable_does_not_persist_or_start_work():
    store = SimpleNamespace(accept=AsyncMock(), get=AsyncMock())
    service = KakaoTurnService(store=store)
    request = KakaoTurnRequest(
        user_id="123",
        block_id="200",
        request_id=str(uuid.uuid4()),
        utterance="정리해줘",
        callback_url="https://bot-api.kakao.com/v1/x",
        expires_at=datetime.now(UTC) + timedelta(seconds=50),
    )
    with pytest.raises(AgentUnavailableError):
        await service.accept(str(uuid.uuid4()), request)
    store.accept.assert_not_awaited()
    store.get.assert_not_awaited()


@pytest.mark.asyncio
async def test_existing_status_is_scoped_to_user():
    rid = str(uuid.uuid4())
    store = SimpleNamespace(
        get=AsyncMock(
            return_value=SimpleNamespace(
                request_id=rid,
                state="SUCCEEDED",
                delivery_status="SUCCESS",
            )
        )
    )
    service = KakaoTurnService(store=store)
    result = await service.get_status(rid, "123")
    assert result.state == "SUCCEEDED" and result.delivery_status == "SUCCESS"
    store.get.assert_awaited_once_with(rid, "123")
    store.get.return_value = None
    assert await service.get_status(rid, "999") is None


@pytest.mark.asyncio
async def test_persisted_kakao_status_survives_engine_removal(clean_db, user_id):
    """실제 DB의 기존 카카오 상태를 조회하며 작업 재접수·상태 갱신은 하지 않는다."""
    from features.experience_agent.storage import ExperienceRepository
    from features.experience_agent.storage.kakao import KakaoTurnStore

    repository = ExperienceRepository(clean_db)
    session = await repository.sessions.get_or_create_session(user_id, "200")
    rid = str(uuid.uuid4())
    store = KakaoTurnStore(clean_db)
    await store.accept(
        request_id=rid,
        user_id=user_id,
        session_id=session.session_id,
        block_id="200",
        request_hash="historical-kakao",
        utterance="지난 요청",
        callback_url="https://bot-api.kakao.com/v1/x",
        expires_at=datetime.now(UTC) + timedelta(seconds=50),
    )
    await clean_db.execute(
        "UPDATE ai_kakao_turn SET state='SUCCEEDED', delivery_status='SUCCESS' WHERE request_id=$1",
        uuid.UUID(rid),
    )
    before = await store.get(rid, user_id)
    service = KakaoTurnService(store=store)
    response = await service.get_status(rid, user_id)
    assert response.state == "SUCCEEDED" and response.delivery_status == "SUCCESS"
    assert await service.get_status(rid, str(int(user_id) + 1)) is None
    assert await store.get(rid, user_id) == before


@pytest.mark.asyncio
@pytest.mark.parametrize("state", ["SUCCEEDED", "FAILED", "EXPIRED"])
async def test_finished_turn_is_not_recovered_for_legacy_usage_flag(clean_db, user_id, state):
    """완료 통지까지 끝난 턴은 과거 사용량 플래그 때문에 재실행하지 않는다."""
    from features.experience_agent.storage import ExperienceRepository
    from features.experience_agent.storage.kakao import KakaoTurnStore

    session = await ExperienceRepository(clean_db).sessions.get_or_create_session(user_id, "200")
    rid = str(uuid.uuid4())
    store = KakaoTurnStore(clean_db)
    await store.accept(
        request_id=rid,
        user_id=user_id,
        session_id=session.session_id,
        block_id="200",
        request_hash="legacy-usage",
        utterance="기존 요청",
        callback_url="https://bot-api.kakao.com/v1/x",
        expires_at=datetime.now(UTC) + timedelta(seconds=50),
    )
    await clean_db.execute(
        """UPDATE ai_kakao_turn SET state=$2, outcome=$2,
           complete_notified=true, usage_reported=false WHERE request_id=$1""",
        uuid.UUID(rid),
        state,
    )
    before = await store.get(rid, user_id)
    assert await store.list_recoverable() == []
    assert await store.claim_worker(rid) is None
    assert await store.get(rid, user_id) == before


@pytest.mark.asyncio
async def test_turn_with_pending_completion_notification_remains_recoverable(clean_db, user_id):
    """사용량 정책 제거와 별개로 완료 통지에 필요한 저장소 기능은 유지한다."""
    from features.experience_agent.storage import ExperienceRepository
    from features.experience_agent.storage.kakao import KakaoTurnStore

    session = await ExperienceRepository(clean_db).sessions.get_or_create_session(user_id, "200")
    rid = str(uuid.uuid4())
    store = KakaoTurnStore(clean_db)
    await store.accept(
        request_id=rid,
        user_id=user_id,
        session_id=session.session_id,
        block_id="200",
        request_hash="pending-notification",
        utterance="기존 요청",
        callback_url="https://bot-api.kakao.com/v1/x",
        expires_at=datetime.now(UTC) + timedelta(seconds=50),
    )
    await clean_db.execute(
        """UPDATE ai_kakao_turn SET state='FAILED', outcome='FAILED',
           complete_notified=false, usage_reported=true WHERE request_id=$1""",
        uuid.UUID(rid),
    )
    assert await store.list_recoverable() == [rid]
    assert await store.claim_worker(rid) is not None


@pytest.mark.asyncio
@pytest.mark.parametrize("legacy_usage_reported", [False, True])
async def test_resolving_unknown_commit_preserves_owner_and_legacy_data(
    clean_db, user_id, legacy_usage_reported
):
    """사용량 복구를 제거해도 실행권 검사·완료 통지·기존 기록은 유지한다."""
    from features.experience_agent.storage import ExperienceRepository
    from features.experience_agent.storage.kakao import KakaoTurnStore

    session = await ExperienceRepository(clean_db).sessions.get_or_create_session(user_id, "200")
    rid = str(uuid.uuid4())
    token = str(uuid.uuid4())
    store = KakaoTurnStore(clean_db)
    await store.accept(
        request_id=rid,
        user_id=user_id,
        session_id=session.session_id,
        block_id="200",
        request_hash="unknown-commit",
        utterance="기존 요청",
        callback_url="https://bot-api.kakao.com/v1/x",
        expires_at=datetime.now(UTC) + timedelta(seconds=50),
    )
    await clean_db.execute(
        """UPDATE ai_kakao_turn SET state='COMMIT_UNKNOWN', worker_token=$2,
           complete_notified=true, usage_reported=$3,
           callback_url=NULL, delivery_status='SUCCESS' WHERE request_id=$1""",
        uuid.UUID(rid),
        uuid.UUID(token),
        legacy_usage_reported,
    )
    before = await store.get(rid, user_id)
    assert not await store.resolve_commit_unknown(rid, str(uuid.uuid4()), "SUCCEEDED")
    assert await store.get(rid, user_id) == before

    assert await store.resolve_commit_unknown(rid, token, "SUCCEEDED")
    after = await store.get(rid, user_id)
    assert after.state == after.outcome == "SUCCEEDED"
    assert not after.complete_notified
    assert after.usage_reported == legacy_usage_reported
    assert after.worker_token == token
    assert after.callback_url is None and after.delivery_status == "SUCCESS"
    assert not await store.resolve_commit_unknown(rid, token, "FAILED")
    assert await store.get(rid, user_id) == after
