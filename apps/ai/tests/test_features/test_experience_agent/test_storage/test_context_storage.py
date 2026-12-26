"""프로그램 설명: Context용 최근 대화 조회의 실제 DB 범위 검증

작성자: 최진혁
최초 작성일: 2026.12.16
"""

from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID, uuid4

import pytest

from features.experience_agent.agent.context import (
    ContextBudget,
    ContextRequest,
    CurrentActivity,
    build_agent_context,
    load_recent_turns,
)
from features.experience_agent.storage import ExperienceRepository

SeedMessage = Callable[..., Awaitable[int]]


@pytest.mark.asyncio
async def test_recent_turn_excludes_current_and_later_messages(
    repo: ExperienceRepository, user_id: str, seed_experience_message: SeedMessage
) -> None:
    """실행 중인 현재 요청과 이후 대화를 제외하고 끝난 대화를 오래된 순서로 가져온다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    current_request_id = str(uuid4())
    await seed_experience_message(
        user_id,
        session.session_id,
        str(uuid4()),
        user_message="오래된 발언",
        ai_responses=["오래된 응답"],
    )
    previous_id = await seed_experience_message(
        user_id,
        session.session_id,
        str(uuid4()),
        user_message="처리 시간 30% 단축",
        ai_responses=["성과 확인", "보완 질문"],
    )
    current_id = await seed_experience_message(
        user_id,
        session.session_id,
        current_request_id,
        user_message="그 성과를 추가",
        ai_responses=[],
        status="running",
    )
    await seed_experience_message(
        user_id,
        session.session_id,
        str(uuid4()),
        user_message="이후 발언",
        ai_responses=["이후 응답"],
    )
    request = ContextRequest(
        user_id=user_id,
        session_id=session.session_id,
        activity_id="200",
        request_id=current_request_id,
        message_id=current_id,
        user_message="그 성과를 추가",
    )
    rows = await load_recent_turns(repo, request)
    assert [row.message.user_message for row in rows] == ["오래된 발언", "처리 시간 30% 단축"]
    assert rows[-1].message.id == previous_id
    assert rows[-1].message.ai_responses == ["성과 확인", "보완 질문"]


@pytest.mark.asyncio
async def test_recent_turns_keep_only_the_latest_five(
    repo: ExperienceRepository, user_id: str, seed_experience_message: SeedMessage
) -> None:
    """대화가 많으면 최신 5개만 오래된 순서로 가져온다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    for number in range(7):
        await seed_experience_message(
            user_id,
            session.session_id,
            str(uuid4()),
            user_message=f"발언 {number}",
            ai_responses=["응답"],
        )
    request_id = str(uuid4())
    message_id = await seed_experience_message(
        user_id, session.session_id, request_id, user_message="현재", ai_responses=[]
    )
    rows = await load_recent_turns(
        repo,
        ContextRequest(
            user_id=user_id,
            session_id=session.session_id,
            activity_id="200",
            request_id=request_id,
            message_id=message_id,
            user_message="현재",
        ),
    )
    assert [row.message.user_message for row in rows] == [f"발언 {n}" for n in range(2, 7)]


@pytest.mark.asyncio
async def test_recent_turn_keeps_failed_file_only_turn_and_first_turn_is_empty(
    repo: ExperienceRepository, user_id: str, seed_experience_message: SeedMessage
) -> None:
    """첫 요청은 빈 목록이며, 파일만 첨부한 실패 턴도 원래 상태로 조회한다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    previous_request_id = str(uuid4())
    previous_id = await seed_experience_message(
        user_id,
        session.session_id,
        previous_request_id,
        user_message=None,
        ai_responses=["추출 실패"],
        attachments=[{"filename": "보고서.pdf", "content_type": "application/pdf"}],
        status="failed",
    )
    request = ContextRequest(
        user_id=user_id,
        session_id=session.session_id,
        activity_id="200",
        request_id=previous_request_id,
        message_id=previous_id,
        user_message="다시 읽어줘",
    )
    assert await load_recent_turns(repo, request) == []
    current_request_id = str(uuid4())
    current_id = await seed_experience_message(
        user_id,
        session.session_id,
        current_request_id,
        user_message="다시 읽어줘",
        ai_responses=[],
    )
    rows = await load_recent_turns(
        repo,
        request.model_copy(
            update={"message_id": current_id, "request_id": UUID(current_request_id)}
        ),
    )
    assert len(rows) == 1
    assert rows[0].message.status == "failed"
    assert rows[0].message.user_message is None
    assert rows[0].message.attachments[0]["filename"] == "보고서.pdf"


@pytest.mark.asyncio
async def test_recent_turn_does_not_mix_other_activities_or_users(
    repo: ExperienceRepository, user_id: str, seed_experience_message: SeedMessage
) -> None:
    """같은 사용자의 다른 활동과 다른 사용자의 최신 발언을 제외한다."""
    own = await repo.sessions.get_or_create_session(user_id, "200")
    other_activity = await repo.sessions.get_or_create_session(user_id, "201")
    other_user_id = str(int(user_id) + 1)
    other_user = await repo.sessions.get_or_create_session(other_user_id, "200")
    own_id = await seed_experience_message(
        user_id,
        own.session_id,
        str(uuid4()),
        user_message="현재 활동의 발언",
        ai_responses=["응답"],
    )
    await seed_experience_message(
        user_id,
        other_activity.session_id,
        str(uuid4()),
        user_message="다른 활동의 발언",
        ai_responses=["응답"],
    )
    await seed_experience_message(
        other_user_id,
        other_user.session_id,
        str(uuid4()),
        user_message="다른 사용자 발언",
        ai_responses=["응답"],
    )
    current_request_id = str(uuid4())
    current_id = await seed_experience_message(
        user_id, own.session_id, current_request_id, user_message="현재 요청", ai_responses=[]
    )
    rows = await load_recent_turns(
        repo,
        ContextRequest(
            user_id=user_id,
            session_id=own.session_id,
            activity_id="200",
            request_id=current_request_id,
            message_id=current_id,
            user_message="현재 요청",
        ),
    )
    assert [row.message.id for row in rows] == [own_id]
    with pytest.raises(ValueError, match="현재 메시지"):
        await repo.messages.get_recent_turns(
            user_id,
            own.session_id,
            activity_id="201",
            before_message_id=current_id,
            exclude_request_id=current_request_id,
            limit=5,
        )
    with pytest.raises(ValueError, match="현재 메시지"):
        await repo.messages.get_recent_turns(
            other_user_id,
            own.session_id,
            activity_id="200",
            before_message_id=current_id,
            exclude_request_id=current_request_id,
            limit=5,
        )


@pytest.mark.asyncio
@pytest.mark.parametrize("scope", [{"activity_id": "201"}, {"session_id": str(uuid4())}])
async def test_recent_turn_rejects_wrong_session_or_activity(
    repo: ExperienceRepository, user_id: str, scope: dict[str, Any]
) -> None:
    """세션이 없거나 활동 소속이 다르면 기록을 조회하지 않는다."""
    own = await repo.sessions.get_or_create_session(user_id, "200")
    request = ContextRequest.model_validate(
        {
            "user_id": user_id,
            "session_id": own.session_id,
            "activity_id": "200",
            "request_id": str(uuid4()),
            "message_id": 1,
            "user_message": "요청",
            **scope,
        }
    )
    with pytest.raises(ValueError, match="사용자·세션·활동"):
        await load_recent_turns(repo, request)


@pytest.mark.asyncio
async def test_recent_turn_rejects_other_users_session(
    repo: ExperienceRepository, user_id: str
) -> None:
    """다른 사용자의 세션을 현재 요청의 세션으로 사용할 수 없다."""
    own = await repo.sessions.get_or_create_session(user_id, "200")
    request = ContextRequest(
        user_id=str(int(user_id) + 1),
        session_id=own.session_id,
        activity_id="200",
        request_id=str(uuid4()),
        message_id=1,
        user_message="요청",
    )
    with pytest.raises(ValueError, match="사용자·세션·활동"):
        await load_recent_turns(repo, request)


@pytest.mark.asyncio
@pytest.mark.parametrize("before_message_id", [0, -1])
async def test_recent_turn_rejects_invalid_boundary(
    repo: ExperienceRepository, user_id: str, before_message_id: int
) -> None:
    """유효하지 않은 메시지 경계로 전체 기록을 읽지 못하게 한다."""
    own = await repo.sessions.get_or_create_session(user_id, "200")
    with pytest.raises(ValueError, match="before_message_id"):
        await repo.messages.get_recent_turns(
            user_id,
            own.session_id,
            activity_id="200",
            before_message_id=before_message_id,
            exclude_request_id=str(uuid4()),
            limit=5,
        )


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid_reference", ["request_id", "message_id"])
async def test_recent_turn_checks_current_message_and_request_match(
    repo: ExperienceRepository,
    user_id: str,
    seed_experience_message: SeedMessage,
    invalid_reference: str,
) -> None:
    """현재 메시지가 없거나 요청 ID와 다르면 조회 경계로 쓰지 않는다."""
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = str(uuid4())
    message_id = await seed_experience_message(
        user_id, session.session_id, request_id, user_message="이전 요청", ai_responses=["답변"]
    )
    request = ContextRequest(
        user_id=user_id,
        session_id=session.session_id,
        activity_id="200",
        request_id=str(uuid4()) if invalid_reference == "request_id" else request_id,
        message_id=message_id if invalid_reference == "request_id" else message_id + 10_000,
        user_message="다른 요청",
    )
    with pytest.raises(ValueError, match="현재 메시지"):
        await load_recent_turns(repo, request)


@pytest.mark.asyncio
async def test_context_rejects_history_loaded_for_another_activity(
    repo: ExperienceRepository, user_id: str, seed_experience_message: SeedMessage
) -> None:
    """B에서 정상 조회한 기록도 A의 Context로 잘못 전달하면 거절한다."""
    a = await repo.sessions.get_or_create_session(user_id, "200")
    b = await repo.sessions.get_or_create_session(user_id, "201")
    await seed_experience_message(
        user_id,
        b.session_id,
        str(uuid4()),
        user_message="B 활동의 기밀 경험",
        ai_responses=["B 응답"],
    )
    b_request_id = str(uuid4())
    b_message_id = await seed_experience_message(
        user_id, b.session_id, b_request_id, user_message="B 요청", ai_responses=[]
    )
    b_request = ContextRequest(
        user_id=user_id,
        session_id=b.session_id,
        activity_id="201",
        request_id=b_request_id,
        message_id=b_message_id,
        user_message="B 요청",
    )
    b_turns = await load_recent_turns(repo, b_request)
    a_request_id = str(uuid4())
    a_message_id = await seed_experience_message(
        user_id, a.session_id, a_request_id, user_message="A 요청", ai_responses=[]
    )
    a_request = ContextRequest(
        user_id=user_id,
        session_id=a.session_id,
        activity_id="200",
        request_id=a_request_id,
        message_id=a_message_id,
        user_message="A 요청",
    )
    with pytest.raises(ValueError, match="소유 범위"):
        build_agent_context(
            request=a_request,
            activity=CurrentActivity(
                user_id=user_id, activity_id="200", name="A", activity_version=1, map_version=1
            ),
            recent_turns=b_turns,
            budget=ContextBudget(
                model_context_tokens=100_000, reserved_output_tokens=1_000, reserved_tool_tokens=0
            ),
            count_tokens=lambda messages: sum(len(str(message.content)) for message in messages),
        )
