"""프로그램 설명: 실제 테스트 DB 기반 세션·결과·대화 조회 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-4: 기존 조회 서비스 검증을 신규 service 참조로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 인증 기반과 분리된 세션·대화·요청 저장소를 사용하도록 연결 |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |
"""

import uuid

import pytest

from features.experience_agent.errors import (
    AgentUnavailableError,
    InvalidRequestError,
    RequestNotFoundError,
    SessionNotFoundError,
)
from features.experience_agent.service import ExperienceMapService
from features.experience_agent.storage import ExperienceRepository

pytestmark = pytest.mark.asyncio


@pytest.fixture
def service(clean_db):
    return ExperienceMapService(repository=ExperienceRepository(clean_db))


async def test_sessions_are_activity_scoped(service, user_id):
    a, state = await service.create_session(user_id, "200")
    again, _ = await service.create_session(user_id, "200")
    b, _ = await service.create_session(user_id, "201")
    assert a == again and a != b and state == "ready"
    assert (await service.get_session_state(user_id, a)).active_request_id is None


async def test_execution_rejection_does_not_claim_request(service, user_id):
    sid, _ = await service.create_session(user_id, "200")
    with pytest.raises(AgentUnavailableError):
        await service.require_execution_available(user_id, sid)
    assert await service.repository.requests.get_latest_request(user_id, sid) is None


async def test_reads_do_not_recover_stale_request(service, clean_db, user_id):
    sid, _ = await service.create_session(user_id, "200")
    rid = str(uuid.uuid4())
    await service.repository.requests.claim_request(user_id, sid, rid, "original")
    await clean_db.execute(
        "UPDATE ai_experience_request SET lease_expires_at = now() - interval '1 hour' WHERE request_id=$1",
        uuid.UUID(rid),
    )
    before = await service.repository.requests.get_request(user_id, rid)
    assert (await service.get_session_state(user_id, sid)).status == "running"
    assert (await service.get_request_state(user_id, sid, rid)).status == "running"
    assert await service.repository.requests.get_request(user_id, rid) == before


async def test_failed_request_is_readable_but_retry_disabled(service, user_id):
    sid, _ = await service.create_session(user_id, "200")
    rid = str(uuid.uuid4())
    claimed = await service.repository.requests.claim_request(user_id, sid, rid, "failed")
    await service.repository.requests.mark_request_failed(
        user_id,
        rid,
        owner_token=claimed.request.owner_token,
        error={"code": "llm_error", "message": "기존 실행 실패"},
        failed_node="refine",
        retryable=True,
    )
    state = await service.get_session_state(user_id, sid)
    result = await service.get_request_state(user_id, sid, rid)
    assert state.status == "failed" and not state.retryable
    assert result.error.message == "기존 실행 실패" and not result.error.retryable
    assert (await service.repository.requests.get_request(user_id, rid)).retryable is True


async def test_request_cannot_be_read_or_cancelled_through_other_session(
    service, clean_db, user_id
):
    a, _ = await service.create_session(user_id, "200")
    b, _ = await service.create_session(user_id, "201")
    rid = str(uuid.uuid4())
    await service.repository.requests.claim_request(user_id, b, rid, "other-activity")
    for operation in [service.get_request_state, service.cancel_request]:
        with pytest.raises(RequestNotFoundError):
            await operation(user_id, a, rid)
    row = await service.repository.requests.get_request(user_id, rid)
    assert row.status == "running"
    assert not await clean_db.fetchval(
        "SELECT cancel_requested FROM ai_experience_request WHERE request_id=$1",
        uuid.UUID(rid),
    )
    await service.cancel_request(user_id, b, rid)
    assert await clean_db.fetchval(
        "SELECT cancel_requested FROM ai_experience_request WHERE request_id=$1",
        uuid.UUID(rid),
    )


async def test_other_user_and_unknown_session_cannot_read(service, user_id):
    sid, _ = await service.create_session(user_id, "200")
    for other_user, other_sid in [(str(int(user_id) + 1), sid), (user_id, str(uuid.uuid4()))]:
        with pytest.raises(SessionNotFoundError):
            await service.get_messages(other_user, other_sid, cursor=None, limit=50)


async def test_messages_preserve_content_and_paging(service, user_id, seed_experience_message):
    sid, _ = await service.create_session(user_id, "200")
    for index in range(2):
        await seed_experience_message(
            user_id,
            sid,
            str(uuid.uuid4()),
            user_message=f"원문 {index}",
            ai_responses=[f"답변 {index}"],
            attachments=[{"filename": "자료.pdf", "content_type": "application/pdf"}],
            status="completed",
            can_revert=False,
        )
    first = await service.get_messages(user_id, sid, cursor=None, limit=1)
    assert len(first.messages) == 1 and first.next_cursor is not None
    assert first.messages[0].attachments[0].filename == "자료.pdf"
    second = await service.get_messages(user_id, sid, cursor=first.next_cursor, limit=1)
    assert len(second.messages) == 1
    assert first.messages[0].request_id != second.messages[0].request_id
    with pytest.raises(InvalidRequestError):
        await service.get_messages(user_id, sid, cursor="invalid", limit=1)
