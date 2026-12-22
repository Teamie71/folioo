"""프로그램 설명: 요청·대화 원자적 저장과 중복·실행권의 실제 DB 검증

작성자: 최진혁
최초 작성일: 2026.12.16
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | 선저장·종료·동시 접수·실패 롤백·Context 연결 검증 [FO-247] |
| 2026.12.17 | 최진혁 | 전체 요청 유일성·중복 시 SQL 롤백 검증 [FO-247] |
"""

import asyncio
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import asyncpg
import pytest
from pydantic import ValidationError

from app.schemas.experience_map import MessageItem
from features.experience_agent.agent.context import ContextRequest, load_recent_turns
from features.experience_agent.api.service import ExperienceMapService
from features.experience_agent.errors import IdempotencyKeyReusedError, SessionNotFoundError
from features.experience_agent.integrations.contracts import CommitResult
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.messages import MessageRepository
from features.experience_agent.storage.requests import ClaimOutcome
from features.experience_agent.storage.turns import TurnInput, TurnRepository


async def make_turn(
    repo: ExperienceRepository, user_id: str, *, activity_id: str = "200", **overrides: Any
) -> TurnInput:
    """소유 활동의 세션과 인증된 요청 입력을 준비한다."""
    session = await repo.sessions.get_or_create_session(user_id, activity_id)
    return TurnInput.model_validate(
        {
            "user_id": user_id,
            "session_id": session.session_id,
            "activity_id": activity_id,
            "request_id": str(uuid4()),
            "user_message": "처리 시간을 30% 줄였어.",
            **overrides,
        }
    )


def make_commit(turn: TurnInput, **overrides: Any) -> CommitResult:
    """다른 활동의 편집으로 전체 맵이 먼저 증가한 저장 성공 결과를 준비한다."""
    return CommitResult.model_validate(
        {
            "request_id": str(turn.request_id),
            "activity_id": turn.activity_id,
            "previous_version": 43,
            "map_version": 44,
            "previous_activity_version": 7,
            "activity_version": 8,
            "revert_to_version": 43,
            "can_revert": True,
            "applied": [],
            **overrides,
        }
    )


@pytest.mark.asyncio
async def test_begin_preserves_long_original_and_returns_message_id(
    repo: ExperienceRepository, user_id: str
) -> None:
    """긴 원문은 공백까지 보존하고 Context에 쓸 실제 정수 메시지 ID를 반환한다."""
    original = "  원문\n" * 10_000
    turn = await make_turn(repo, user_id, user_message=original)
    started = await repo.turns.begin_turn(turn)
    assert started.outcome is ClaimOutcome.CLAIMED
    assert started.request.owner_token is not None
    assert started.message.id > 0
    assert started.message.user_message == original
    assert started.message.status == started.request.status == "running"
    assert started.message.ai_responses == []
    assert started.message.can_revert is None
    context_request = ContextRequest(
        **turn.model_dump(exclude={"channel", "view"}), message_id=started.message.id
    )
    assert await load_recent_turns(repo, context_request) == []
    history = await ExperienceMapService(repo).get_messages(
        user_id, str(turn.session_id), cursor=None, limit=50
    )
    assert history.messages[0].status == "running"
    assert history.messages[0].user_message == original


@pytest.mark.asyncio
async def test_completed_turn_updates_same_row_and_replays_without_new_execution(
    repo: ExperienceRepository, user_id: str
) -> None:
    """직접 답변을 같은 행에 저장하고 재전송 시 같은 결과·메시지를 반환한다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    finished = await repo.turns.complete_turn(
        user_id,
        str(turn.session_id),
        str(turn.request_id),
        owner_token=started.request.owner_token,
        ai_responses=["성과를 확인했어요."],
    )
    assert finished.request.status == finished.message.status == "completed"
    assert finished.message.id == started.message.id
    assert finished.message.user_message == turn.user_message
    assert finished.message.ai_responses == ["성과를 확인했어요."]
    assert finished.message.can_revert is False
    assert finished.request.owner_token is None
    assert finished.request.committed_version is None
    replay = await repo.turns.begin_turn(turn)
    assert replay.outcome is ClaimOutcome.REPLAY
    assert replay.message == finished.message
    assert (
        await repo.turns.complete_turn(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            owner_token=started.request.owner_token,
            ai_responses=["덮어쓸 답변"],
        )
        is None
    )


@pytest.mark.asyncio
async def test_commit_records_two_versions_without_rejecting_other_activity_change(
    repo: ExperienceRepository, user_id: str
) -> None:
    """다른 활동 때문에 전체 맵 버전만 달라도 성공 결과의 실제 두 버전을 저장한다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    token = started.request.owner_token
    assert await repo.requests.set_base_versions(
        user_id, str(turn.request_id), owner_token=token, map_version=42, activity_version=7
    )
    result = make_commit(turn)
    finished = await repo.turns.complete_turn(
        user_id,
        str(turn.session_id),
        str(turn.request_id),
        owner_token=token,
        ai_responses=["성과를 반영했어요."],
        commit_result=result,
    )
    assert finished.request.base_map_version == 42
    assert finished.request.base_activity_version == 7
    assert finished.request.committed_version == 44
    assert finished.request.committed_activity_version == 8
    assert finished.request.result == result.model_dump(mode="json")
    assert finished.message.can_revert is True


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "overrides",
    [
        {"request_id": str(uuid4())},
        {"activity_id": "201"},
        {"previous_activity_version": 6},
        {"activity_version": None},
        {"map_version": 45},
    ],
)
async def test_wrong_commit_result_cannot_finish_turn(
    repo: ExperienceRepository, user_id: str, overrides: dict[str, Any]
) -> None:
    """다른 요청·활동 또는 잘못된 버전의 저장 결과로 완료하지 않는다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    await repo.requests.set_base_versions(
        user_id,
        str(turn.request_id),
        owner_token=started.request.owner_token,
        map_version=42,
        activity_version=7,
    )
    with pytest.raises(ValueError, match="저장 결과"):
        await repo.turns.complete_turn(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            owner_token=started.request.owner_token,
            ai_responses=["반영"],
            commit_result=make_commit(turn, **overrides),
        )
    assert (await repo.requests.get_request(user_id, str(turn.request_id))).status == "running"
    assert (
        await repo.messages.get_message(user_id, str(turn.session_id), str(turn.request_id))
    ).status == "running"


@pytest.mark.asyncio
async def test_failure_and_cancellation_preserve_original_and_do_not_restart(
    repo: ExperienceRepository, user_id: str
) -> None:
    """중단은 failed+cancelled로 기록하며 원문을 유지하고 같은 요청을 재실행하지 않는다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    await repo.requests.request_cancellation(user_id, str(turn.request_id))
    assert (
        await repo.turns.complete_turn(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            owner_token=started.request.owner_token,
            ai_responses=["잘못된 성공 안내"],
        )
        is None
    )
    finished = await repo.turns.fail_turn(
        user_id,
        str(turn.session_id),
        str(turn.request_id),
        owner_token=started.request.owner_token,
        ai_responses=["뒤늦은 오류"],
        error={"code": "llm_error"},
    )
    assert finished.request.error["code"] == "cancelled"
    assert finished.request.cancel_requested
    assert not finished.request.retryable
    assert finished.message.user_message == turn.user_message
    assert finished.message.status == "failed"
    assert finished.message.ai_responses == ["요청이 중단되었습니다."]
    assert finished.message.can_revert is None
    assert (await repo.turns.begin_turn(turn)).outcome is ClaimOutcome.RETRY_REQUIRED


@pytest.mark.asyncio
async def test_failed_file_only_turn_retains_attachment_ids_and_order(
    repo: ExperienceRepository, user_id: str
) -> None:
    """파일만 보낸 요청도 실패 후 첨부 ID·이름·순서를 보존한다."""
    attachments = [
        {
            "attachment_id": str(uuid4()),
            "filename": f"보고서{i}.pdf",
            "content_type": "application/pdf",
        }
        for i in range(5)
    ]
    turn = await make_turn(repo, user_id, user_message=None, attachments=attachments)
    started = await repo.turns.begin_turn(turn)
    assert started.message.attachments == attachments
    finished = await repo.turns.fail_turn(
        user_id,
        str(turn.session_id),
        str(turn.request_id),
        owner_token=started.request.owner_token,
        ai_responses=["파일 추출에 실패했어요."],
        error={"code": "file_extraction_failed", "message": "추출 실패"},
    )
    assert finished.message.attachments == attachments
    assert finished.message.id == started.message.id
    assert finished.request.error["code"] == "file_extraction_failed"


@pytest.mark.asyncio
async def test_concurrent_identical_requests_claim_and_store_once(
    repo: ExperienceRepository, user_id: str, clean_db: asyncpg.Pool
) -> None:
    """동일 요청이 동시에 여덟 번 도착해도 요청·원문은 각각 한 행이다."""
    turn = await make_turn(repo, user_id)
    results = await asyncio.gather(*[repo.turns.begin_turn(turn) for _ in range(8)])
    assert sum(result.outcome is ClaimOutcome.CLAIMED for result in results) == 1
    assert sum(result.outcome is ClaimOutcome.SESSION_BUSY for result in results) == 7
    assert len({result.message.id for result in results}) == 1
    assert (
        await clean_db.fetchval(
            "SELECT count(*) FROM ai_experience_message WHERE user_id=$1", int(user_id)
        )
        == 1
    )
    assert (
        await clean_db.fetchval(
            "SELECT count(*) FROM ai_experience_request WHERE user_id=$1", int(user_id)
        )
        == 1
    )


@pytest.mark.asyncio
async def test_concurrent_same_id_different_content_is_rejected(
    repo: ExperienceRepository, user_id: str
) -> None:
    """동시에 도착해도 같은 요청 ID의 다른 내용은 기존 원문을 바꾸지 않는다."""
    turn = await make_turn(repo, user_id)
    other = turn.model_copy(update={"user_message": "다른 원문"})
    results = await asyncio.gather(
        repo.turns.begin_turn(turn), repo.turns.begin_turn(other), return_exceptions=True
    )
    assert sum(isinstance(result, IdempotencyKeyReusedError) for result in results) == 1
    assert sum(getattr(result, "outcome", None) is ClaimOutcome.CLAIMED for result in results) == 1


@pytest.mark.asyncio
async def test_busy_session_does_not_leave_second_request_or_message(
    repo: ExperienceRepository, user_id: str, clean_db: asyncpg.Pool
) -> None:
    """다른 요청이 실행 중이면 새 요청·대화 중 어느 것도 남기지 않는다."""
    first = await make_turn(repo, user_id)
    second = await make_turn(repo, user_id)
    await repo.turns.begin_turn(first)
    result = await repo.turns.begin_turn(second)
    assert result.outcome is ClaimOutcome.SESSION_BUSY
    assert result.request is None and result.message is None
    assert await repo.requests.get_request(user_id, str(second.request_id)) is None
    assert (
        await clean_db.fetchval(
            "SELECT count(*) FROM ai_experience_message WHERE user_id=$1", int(user_id)
        )
        == 1
    )


@pytest.mark.asyncio
async def test_other_activities_can_start_independently_but_request_id_is_not_reused(
    repo: ExperienceRepository, user_id: str
) -> None:
    """활동별로 독립 실행하되 같은 요청 ID를 다른 활동에 재사용하지 않는다."""
    a = await make_turn(repo, user_id)
    b = await make_turn(repo, user_id, activity_id="201")
    results = await asyncio.gather(repo.turns.begin_turn(a), repo.turns.begin_turn(b))
    assert all(result.outcome is ClaimOutcome.CLAIMED for result in results)
    with pytest.raises(IdempotencyKeyReusedError):
        await repo.turns.begin_turn(b.model_copy(update={"request_id": a.request_id}))


@pytest.mark.asyncio
async def test_insert_failure_rolls_back_request(
    repo: ExperienceRepository, user_id: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """원문 저장이 실패하면 이미 확보한 요청도 함께 롤백한다."""

    async def fail_insert(*args: Any, **kwargs: Any) -> None:
        """원문 저장 단계의 장애를 재현한다."""
        raise RuntimeError("테스트용 저장 오류")

    turn = await make_turn(repo, user_id)
    monkeypatch.setattr(MessageRepository, "_insert_pending", fail_insert)
    with pytest.raises(RuntimeError, match="테스트용"):
        await repo.turns.begin_turn(turn)
    assert await repo.requests.get_request(user_id, str(turn.request_id)) is None
    assert (
        await repo.messages.get_message(user_id, str(turn.session_id), str(turn.request_id)) is None
    )


@pytest.mark.asyncio
async def test_final_message_failure_rolls_back_request_completion(
    repo: ExperienceRepository, user_id: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """답변 갱신에 실패하면 요청만 완료되는 불일치를 남기지 않는다."""

    async def missing_message(*args: Any, **kwargs: Any) -> None:
        """종료할 메시지를 갱신하지 못한 경우를 재현한다."""
        return None

    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    before = await repo.requests.get_request(user_id, str(turn.request_id))
    monkeypatch.setattr(MessageRepository, "_finish", missing_message)
    with pytest.raises(ValueError, match="선저장 대화"):
        await repo.turns.complete_turn(
            user_id,
            str(turn.session_id),
            str(turn.request_id),
            owner_token=started.request.owner_token,
            ai_responses=["완료"],
        )
    assert await repo.requests.get_request(user_id, str(turn.request_id)) == before
    assert (
        await repo.messages.get_message(user_id, str(turn.session_id), str(turn.request_id))
    ).status == "running"


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid", ["owner", "expired", "user", "session"])
async def test_wrong_or_expired_execution_cannot_finish(
    repo: ExperienceRepository, user_id: str, clean_db: asyncpg.Pool, invalid: str
) -> None:
    """실행권·유효 기한·사용자·세션이 다르면 원문과 상태를 변경하지 않는다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    token = str(uuid4()) if invalid == "owner" else started.request.owner_token
    if invalid == "expired":
        await clean_db.execute(
            "UPDATE ai_experience_request SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE user_id=$1",
            int(user_id),
        )
    result = await repo.turns.complete_turn(
        str(int(user_id) + 1) if invalid == "user" else user_id,
        str(uuid4()) if invalid == "session" else str(turn.session_id),
        str(turn.request_id),
        owner_token=token,
        ai_responses=["완료"],
    )
    assert result is None
    assert (await repo.requests.get_request(user_id, str(turn.request_id))).status == "running"
    assert (
        await repo.messages.get_message(user_id, str(turn.session_id), str(turn.request_id))
    ).ai_responses == []


@pytest.mark.asyncio
async def test_begin_requires_owned_activity_session(
    repo: ExperienceRepository, user_id: str
) -> None:
    """다른 사용자·활동의 세션이나 없는 세션에는 원문을 저장하지 않는다."""
    turn = await make_turn(repo, user_id)
    for changes in [
        {"user_id": str(int(user_id) + 1)},
        {"activity_id": "201"},
        {"session_id": uuid4()},
    ]:
        with pytest.raises(SessionNotFoundError):
            await repo.turns.begin_turn(turn.model_copy(update=changes))


@pytest.mark.asyncio
async def test_request_hash_keeps_attachment_order_and_canonical_uuid(
    repo: ExperienceRepository, user_id: str
) -> None:
    """UUID 대소문자는 같은 요청이며 첨부 순서·원문 변경은 다른 요청이다."""
    attachments = [
        {"attachment_id": str(uuid4()), "filename": name, "content_type": "text/plain"}
        for name in ["첫째.txt", "둘째.txt"]
    ]
    turn = await make_turn(repo, user_id, attachments=attachments)
    upper = TurnInput.model_validate(
        {**turn.model_dump(mode="json"), "request_id": str(turn.request_id).upper()}
    )
    assert turn.request_hash() == upper.request_hash()
    assert (
        turn.request_hash()
        != turn.model_copy(update={"attachments": tuple(reversed(turn.attachments))}).request_hash()
    )
    assert (
        turn.request_hash()
        != turn.model_copy(update={"user_message": turn.user_message + " "}).request_hash()
    )
    assert turn.request_hash() != turn.model_copy(update={"channel": "KAKAO"}).request_hash()


@pytest.mark.asyncio
async def test_invalid_input_and_duplicate_attachments_are_rejected(
    repo: ExperienceRepository, user_id: str
) -> None:
    """빈 요청·6개 첨부·같은 첨부 중복은 접수 전에 거절한다."""
    turn = await make_turn(repo, user_id)
    attachment = {
        "attachment_id": str(uuid4()),
        "filename": "파일.txt",
        "content_type": "text/plain",
    }
    for overrides in [
        {"user_message": "  "},
        {"attachments": [attachment] * 2},
        {"attachments": [attachment] * 6},
    ]:
        with pytest.raises(ValidationError):
            TurnInput.model_validate({**turn.model_dump(mode="json"), **overrides})


@pytest.mark.asyncio
async def test_pending_message_schema_and_unique_constraint(
    repo: ExperienceRepository, user_id: str, clean_db: asyncpg.Pool
) -> None:
    """선저장 중 상태를 API가 읽을 수 있고 DB도 동일 요청의 중복 행을 거절한다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    assert (
        MessageItem(
            request_id=str(turn.request_id),
            status="running",
            created_at=started.message.created_at.isoformat(),
        ).status
        == "running"
    )
    with pytest.raises(asyncpg.UniqueViolationError):
        await clean_db.execute(
            "INSERT INTO ai_experience_message(user_id, session_id, request_id) VALUES($1,$2,$3)",
            int(user_id),
            turn.session_id,
            turn.request_id,
        )


@pytest.mark.asyncio
@pytest.mark.parametrize("statuses", [["completed", "failed"], ["failed", "failed"]])
async def test_migration_rejects_duplicates_without_changing_originals(
    clean_db: asyncpg.Pool,
    statuses: list[str],
) -> None:
    """중복이 남으면 적용을 중단하고 원문·기존 상태 제약을 그대로 보존한다."""
    migration = (
        Path(__file__).resolve().parents[3]
        / "app/db/migrations/20261216_experience_map_turn_messages.sql"
    ).read_text()
    schema = "fo247_migration_" + uuid4().hex
    async with clean_db.acquire() as conn:
        await conn.execute(f'CREATE SCHEMA "{schema}"')
        try:
            await conn.execute(f'SET search_path TO "{schema}"')
            await conn.execute(
                "CREATE TABLE ai_experience_message(user_id int, request_id uuid, user_message text, status text CONSTRAINT ai_experience_message_status_check CHECK(status IN ('completed','failed')))"
            )
            rid = uuid4()
            for text, status in zip(["원문1", "원문2"], statuses, strict=True):
                await conn.execute(
                    "INSERT INTO ai_experience_message VALUES(1,$1,$2,$3)", rid, text, status
                )
            with pytest.raises(asyncpg.UniqueViolationError):
                await conn.execute(migration)
            await conn.execute("ROLLBACK")
            old_constraint = await conn.fetchval(
                "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                "WHERE conrelid='ai_experience_message'::regclass AND conname='ai_experience_message_status_check'"
            )
            assert "running" not in old_constraint
            assert await conn.fetchval("SELECT count(*) FROM ai_experience_message") == 2
            assert (
                await conn.fetchval(
                    "SELECT count(DISTINCT user_message) FROM ai_experience_message"
                )
                == 2
            )
        finally:
            await conn.execute("ROLLBACK")
            await conn.execute("SET search_path TO public")
            await conn.execute(f'DROP SCHEMA "{schema}" CASCADE')


@pytest.mark.asyncio
async def test_same_text_with_new_request_id_is_a_new_turn(
    repo: ExperienceRepository, user_id: str
) -> None:
    """같은 문장을 새 요청으로 보내면 새 턴이며 직전 턴은 Context에서 읽힌다."""
    first = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(first)
    await repo.turns.complete_turn(
        user_id,
        str(first.session_id),
        str(first.request_id),
        owner_token=started.request.owner_token,
        ai_responses=["이전 답변"],
    )
    second = first.model_copy(update={"request_id": uuid4()})
    next_turn = await repo.turns.begin_turn(second)
    assert next_turn.outcome is ClaimOutcome.CLAIMED
    assert next_turn.message.id != started.message.id
    recent = await load_recent_turns(
        repo,
        ContextRequest(
            **second.model_dump(exclude={"channel", "view"}), message_id=next_turn.message.id
        ),
    )
    assert recent[0].message.id == started.message.id
    assert recent[0].message.ai_responses == ["이전 답변"]


@pytest.mark.asyncio
async def test_lease_expiring_while_waiting_for_lock_cannot_finish(
    repo: ExperienceRepository,
    user_id: str,
    clean_db: asyncpg.Pool,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """트랜잭션 시작 당시 유효해도 잠금 대기 중 실행권이 만료되면 저장하지 않는다."""
    turn = await make_turn(repo, user_id)
    started = await repo.turns.begin_turn(turn)
    entered = asyncio.Event()
    original = TurnRepository._lock_session

    async def signal_session_lock(conn: asyncpg.Connection, uid: str, sid: str) -> str | None:
        """종료 트랜잭션이 시작됐음을 알리고 실제 세션 잠금은 유지한다."""
        result = await original(conn, uid, sid)
        entered.set()
        return result

    monkeypatch.setattr(TurnRepository, "_lock_session", staticmethod(signal_session_lock))
    async with clean_db.acquire() as conn, conn.transaction():
        await conn.fetchrow(
            "SELECT request_id FROM ai_experience_request WHERE user_id=$1 AND request_id=$2 FOR UPDATE",
            int(user_id),
            turn.request_id,
        )
        task = asyncio.create_task(
            repo.turns.complete_turn(
                user_id,
                str(turn.session_id),
                str(turn.request_id),
                owner_token=started.request.owner_token,
                ai_responses=["늦은 답변"],
            )
        )
        await asyncio.wait_for(entered.wait(), timeout=3)
        await conn.execute(
            "UPDATE ai_experience_request SET lease_expires_at=clock_timestamp()+interval '100 milliseconds' WHERE user_id=$1 AND request_id=$2",
            int(user_id),
            turn.request_id,
        )
        await asyncio.sleep(0.2)
    assert await asyncio.wait_for(task, timeout=3) is None
    assert (
        await repo.messages.get_message(user_id, str(turn.session_id), str(turn.request_id))
    ).status == "running"


@pytest.mark.asyncio
async def test_migration_preserves_history_and_can_run_twice(clean_db: asyncpg.Pool) -> None:
    """정상 과거 원문은 보존하며 SQL을 두 번 적용해도 같은 상태를 유지한다."""
    migration = (
        Path(__file__).resolve().parents[3]
        / "app/db/migrations/20261216_experience_map_turn_messages.sql"
    ).read_text()
    schema = "fo247_migration_" + uuid4().hex
    async with clean_db.acquire() as conn:
        await conn.execute(f'CREATE SCHEMA "{schema}"')
        try:
            await conn.execute(f'SET search_path TO "{schema}"')
            await conn.execute(
                "CREATE TABLE ai_experience_message(user_id int, request_id uuid, user_message text, status text CONSTRAINT ai_experience_message_status_check CHECK(status IN ('completed','failed')))"
            )
            rid = uuid4()
            await conn.execute(
                "INSERT INTO ai_experience_message VALUES(1,$1,'보존할 원문','completed')", rid
            )
            await conn.execute(migration)
            await conn.execute(migration)
            assert (
                await conn.fetchval(
                    "SELECT user_message FROM ai_experience_message WHERE request_id=$1", rid
                )
                == "보존할 원문"
            )
            new_rid = uuid4()
            await conn.execute(
                "INSERT INTO ai_experience_message VALUES(1,$1,'새 원문','running')", new_rid
            )
            with pytest.raises(asyncpg.UniqueViolationError):
                await conn.execute(
                    "INSERT INTO ai_experience_message VALUES(1,$1,'중복','completed')",
                    new_rid,
                )
        finally:
            await conn.execute("ROLLBACK")
            await conn.execute("SET search_path TO public")
            await conn.execute(f'DROP SCHEMA "{schema}" CASCADE')


@pytest.mark.asyncio
async def test_message_uniqueness_is_per_user_request_not_session(
    repo: ExperienceRepository, user_id: str, clean_db: asyncpg.Pool
) -> None:
    """동일 사용자·요청 ID는 세션이 달라도 중복 저장할 수 없다."""
    turn = await make_turn(repo, user_id)
    other_session = await repo.sessions.get_or_create_session(user_id, "201")
    await repo.turns.begin_turn(turn)
    with pytest.raises(asyncpg.UniqueViolationError):
        await clean_db.execute(
            "INSERT INTO ai_experience_message(user_id,session_id,request_id) VALUES($1,$2,$3)",
            int(user_id),
            UUID(other_session.session_id),
            turn.request_id,
        )


@pytest.mark.asyncio
async def test_existing_message_without_request_is_not_overwritten(
    repo: ExperienceRepository, user_id: str, clean_db: asyncpg.Pool
) -> None:
    """요청 없이 남은 과거 메시지를 새 원문으로 덮거나 재실행하지 않는다."""
    turn = await make_turn(repo, user_id)
    message_id = await clean_db.fetchval(
        "INSERT INTO ai_experience_message(user_id,session_id,request_id,user_message,status) "
        "VALUES($1,$2,$3,'보존할 과거 기록','completed') RETURNING id",
        int(user_id),
        turn.session_id,
        turn.request_id,
    )
    with pytest.raises(IdempotencyKeyReusedError):
        await repo.turns.begin_turn(turn)
    assert await repo.requests.get_request(user_id, str(turn.request_id)) is None
    rows, _ = await repo.messages.list_messages(
        user_id, str(turn.session_id), cursor=None, limit=10
    )
    assert [row.id for row in rows] == [message_id]
    assert rows[0].user_message == "보존할 과거 기록"


@pytest.mark.asyncio
async def test_same_request_id_for_different_users_is_independent(
    repo: ExperienceRepository, user_id: str
) -> None:
    """요청 ID가 같아도 사용자가 다르면 각각의 원문을 독립적으로 저장한다."""
    first = await make_turn(repo, user_id)
    second = await make_turn(repo, str(int(user_id) + 1), request_id=first.request_id)
    results = await asyncio.gather(repo.turns.begin_turn(first), repo.turns.begin_turn(second))
    assert all(result.outcome is ClaimOutcome.CLAIMED for result in results)
    assert results[0].message.id != results[1].message.id
