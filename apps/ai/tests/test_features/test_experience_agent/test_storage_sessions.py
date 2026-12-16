"""프로그램 설명: sessions 저장소의 실제 PostgreSQL 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 저장소 테스트 분리 및 새 정책에 필요한 보호 검증 |
| 2026.12.15 | 최진혁 | FO-245: 옛 화면 설정의 DB 조회 회귀 검증 및 30일 삭제 전용 테스트 정리 |
"""

import asyncio
import uuid

import pytest


@pytest.mark.asyncio
async def test_get_or_create_session_creates_once(repo, user_id):
    """사용자·활동마다 세션은 1개다. 같은 활동은 같은 세션을 사용한다."""
    first = await repo.sessions.get_or_create_session(user_id, "200")
    second = await repo.sessions.get_or_create_session(user_id, "200")

    assert first.session_id == second.session_id
    assert first.user_id == user_id


@pytest.mark.asyncio
async def test_concurrent_session_creation_yields_one(repo, user_id):
    """여러 worker가 동시에 만들어도 세션은 하나다."""
    results = await asyncio.gather(
        *[repo.sessions.get_or_create_session(user_id, "200") for _ in range(10)]
    )

    assert len({r.session_id for r in results}) == 1


@pytest.mark.asyncio
async def test_get_session_blocks_other_user(repo, user_id):
    """다른 사용자의 세션은 조회되지 않는다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    other_user = str(int(user_id) + 1)

    assert await repo.sessions.get_session(user_id, session.session_id) is not None
    assert await repo.sessions.get_session(other_user, session.session_id) is None


@pytest.mark.asyncio
async def test_active_gap_round_trip(repo, user_id):
    """gap을 저장하고 다음 턴에 읽는다. 없으면 null로 비운다 (5-10)."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    gap = {
        "gap_id": str(uuid.uuid4()),
        "gap_type": "extend_block",
        "anchor_block_id": "3055",
        "message": "그 해결 방법을 고른 기준이 무엇이었나요?",
        "created_request_id": str(uuid.uuid4()),
    }

    await repo.sessions.save_active_gap(user_id, session.session_id, gap)
    assert (await repo.sessions.get_session(user_id, session.session_id)).active_gap == gap

    await repo.sessions.save_active_gap(user_id, session.session_id, None)
    assert (await repo.sessions.get_session(user_id, session.session_id)).active_gap is None


@pytest.mark.asyncio
async def test_different_activities_have_independent_sessions(repo, user_id):
    a = await repo.sessions.get_or_create_session(user_id, "200")
    b = await repo.sessions.get_or_create_session(user_id, "201")
    assert a.session_id != b.session_id
    await repo.sessions.save_active_gap(user_id, a.session_id, {"message": "성과는?"})
    assert (await repo.sessions.get_session(user_id, b.session_id)).active_gap is None


@pytest.mark.asyncio
async def test_other_user_cannot_replace_active_gap(repo, user_id):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    await repo.sessions.save_active_gap(user_id, session.session_id, {"message": "원래 질문"})
    await repo.sessions.save_active_gap(
        str(int(user_id) + 1), session.session_id, {"message": "변경"}
    )
    assert (await repo.sessions.get_session(user_id, session.session_id)).active_gap == {
        "message": "원래 질문"
    }
