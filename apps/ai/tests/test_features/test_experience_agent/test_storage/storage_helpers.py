"""프로그램 설명: DB 저장소 테스트의 요청 식별·실행권 준비 도우미

작성자: 미확인
최초 작성일: 미확인
"""

import uuid

HASH_A = "a" * 64
HASH_B = "b" * 64


def new_request_id() -> str:
    return str(uuid.uuid4())


async def claim(repo, user_id: str, session_id: str, request_id: str, request_hash=None) -> str:
    result = await repo.requests.claim_request(
        user_id, session_id, request_id, request_hash or HASH_A
    )
    assert result.request is not None, f"claim 실패: {result.outcome}"
    return result.request.owner_token


async def complete(repo, user_id: str, request_id: str, **kwargs):
    row = await repo.requests.get_request(user_id, request_id)
    return await repo.requests.mark_request_completed(
        user_id, request_id, owner_token=row.owner_token, **kwargs
    )


async def fail(repo, user_id: str, request_id: str, **kwargs):
    row = await repo.requests.get_request(user_id, request_id)
    kwargs.setdefault("error", {"code": "llm_error"})
    return await repo.requests.mark_request_failed(
        user_id, request_id, owner_token=row.owner_token, **kwargs
    )
