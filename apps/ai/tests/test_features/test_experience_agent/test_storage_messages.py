"""프로그램 설명: messages 저장소의 실제 PostgreSQL 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 저장소 테스트 분리 및 새 정책에 필요한 보호 검증 |
| 2026.12.15 | 최진혁 | FO-245: 옛 화면 설정의 DB 조회 회귀 검증 및 30일 삭제 전용 테스트 정리 |
"""

import pytest

from .storage_helpers import new_request_id


@pytest.mark.asyncio
async def test_list_messages_preserves_historical_content(repo, user_id, seed_experience_message):
    """저장한 메시지를 id 오름차순으로 그대로 돌려받는다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = new_request_id()

    await seed_experience_message(
        user_id,
        session.session_id,
        request_id,
        user_message="결제 오류를 해결했다.",
        ai_responses=["내용을 정리했어요.", "더 구체적으로 알려주실 수 있나요?"],
    )

    rows, next_cursor = await repo.messages.list_messages(
        user_id, session.session_id, cursor=None, limit=50
    )

    assert next_cursor is None
    assert len(rows) == 1
    assert rows[0].request_id == request_id
    assert rows[0].user_message == "결제 오류를 해결했다."
    assert rows[0].ai_responses == ["내용을 정리했어요.", "더 구체적으로 알려주실 수 있나요?"]


@pytest.mark.asyncio
async def test_list_messages_paginates_with_cursor(repo, user_id, seed_experience_message):
    """limit 만큼 꽉 채워 왔을 때만 다음 커서를 주고, 커서 이후부터 이어서 준다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    for index in range(3):
        await seed_experience_message(
            user_id,
            session.session_id,
            new_request_id(),
            user_message=f"메시지 {index}",
            ai_responses=[f"응답 {index}"],
        )

    first_page, cursor = await repo.messages.list_messages(
        user_id, session.session_id, cursor=None, limit=2
    )
    assert [row.user_message for row in first_page] == ["메시지 0", "메시지 1"]
    assert cursor == first_page[-1].id

    second_page, next_cursor = await repo.messages.list_messages(
        user_id, session.session_id, cursor=cursor, limit=2
    )
    assert [row.user_message for row in second_page] == ["메시지 2"]
    # 마지막 페이지는 limit 을 못 채웠으므로 다음 커서가 없다.
    assert next_cursor is None


@pytest.mark.asyncio
async def test_list_messages_is_scoped_to_session(repo, user_id, seed_experience_message):
    """다른 세션의 메시지는 안 섞인다."""
    session_a = await repo.sessions.get_or_create_session(user_id, "200")
    other_user = str(int(user_id) + 1)
    session_b = await repo.sessions.get_or_create_session(other_user, "200")

    await seed_experience_message(
        user_id, session_a.session_id, new_request_id(), user_message="A", ai_responses=["a"]
    )
    await seed_experience_message(
        other_user, session_b.session_id, new_request_id(), user_message="B", ai_responses=["b"]
    )

    rows, _ = await repo.messages.list_messages(
        user_id, session_a.session_id, cursor=None, limit=50
    )

    assert [row.user_message for row in rows] == ["A"]


@pytest.mark.asyncio
async def test_list_messages_preserves_attachments_status_and_can_revert(
    repo, user_id, seed_experience_message
):
    """첨부파일·실패 상태·되돌림 가능 여부(2026-09-20)가 그대로 저장된다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")

    await seed_experience_message(
        user_id,
        session.session_id,
        new_request_id(),
        user_message="이력서를 정리해줘",
        ai_responses=["내용을 분석하여 경험을 정리했어요."],
        attachments=[{"filename": "이력서.pdf", "content_type": "application/pdf"}],
        status="completed",
        can_revert=True,
    )
    failed_request_id = new_request_id()
    await seed_experience_message(
        user_id,
        session.session_id,
        failed_request_id,
        user_message="이 내용도 정리해줘",
        ai_responses=["AI 처리 중 오류가 발생했습니다."],
        status="failed",
    )

    rows, _ = await repo.messages.list_messages(user_id, session.session_id, cursor=None, limit=50)

    assert rows[0].attachments == [{"filename": "이력서.pdf", "content_type": "application/pdf"}]
    assert rows[0].status == "completed"
    assert rows[0].can_revert is True

    assert rows[1].request_id == failed_request_id
    assert rows[1].status == "failed"
    assert rows[1].can_revert is None
    assert rows[1].attachments == []


@pytest.mark.asyncio
async def test_list_messages_allows_historical_file_only_turn(
    repo, user_id, seed_experience_message
):
    """파일만 첨부된 턴은 user_message 없이 저장된다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")

    await seed_experience_message(
        user_id,
        session.session_id,
        new_request_id(),
        user_message=None,
        ai_responses=["파일을 분석했어요."],
    )

    rows, _ = await repo.messages.list_messages(user_id, session.session_id, cursor=None, limit=50)

    assert rows[0].user_message is None


@pytest.mark.asyncio
async def test_same_user_other_activity_messages_do_not_mix(repo, user_id, seed_experience_message):
    a = await repo.sessions.get_or_create_session(user_id, "200")
    b = await repo.sessions.get_or_create_session(user_id, "201")
    await seed_experience_message(
        user_id, a.session_id, new_request_id(), user_message="A", ai_responses=["a"]
    )
    await seed_experience_message(
        user_id, b.session_id, new_request_id(), user_message="B", ai_responses=["b"]
    )
    rows, _ = await repo.messages.list_messages(user_id, a.session_id, cursor=None, limit=10)
    assert [r.user_message for r in rows] == ["A"]
    assert await repo.messages.list_messages(
        str(int(user_id) + 1), a.session_id, cursor=None, limit=10
    ) == ([], None)


@pytest.mark.asyncio
async def test_exactly_full_last_page_has_no_next_cursor(repo, user_id, seed_experience_message):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    for i in range(2):
        await seed_experience_message(
            user_id, session.session_id, new_request_id(), user_message=str(i), ai_responses=[]
        )
    rows, cursor = await repo.messages.list_messages(
        user_id, session.session_id, cursor=None, limit=2
    )
    assert len(rows) == 2 and cursor is None


@pytest.mark.asyncio
@pytest.mark.parametrize("limit", [0, -1])
async def test_invalid_message_page_size_is_rejected(repo, user_id, limit):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    with pytest.raises(ValueError, match="limit"):
        await repo.messages.list_messages(user_id, session.session_id, cursor=None, limit=limit)
