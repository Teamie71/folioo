"""프로그램 설명: 카카오 접수 차단 및 기존 상태 조회 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |


"""

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from features.experience_map.errors import AgentUnavailableError
from features.experience_map.kakao.schemas import KakaoTurnRequest
from features.experience_map.kakao.service import KakaoTurnService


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
    from features.experience_map.kakao.store import KakaoTurnStore
    from features.experience_map.repository import ExperienceMapRepository

    repository = ExperienceMapRepository(clean_db)
    session = await repository.get_or_create_session(user_id, "200")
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
