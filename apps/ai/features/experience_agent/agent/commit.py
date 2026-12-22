"""프로그램 설명: 확정한 변경안을 메인 서버 맵에 저장하고 응답 유실 시 실제 저장 여부를 확인

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 변경안→저장 요청 변환, 저장 전송·충돌·거절·응답 유실 확인 [FO-252] |

## 역할

- 변경안 작업에서 근거·후보 같은 내부 필드를 빼고 메인 서버 저장 형식으로 바꾼다.
- 저장은 자동 재전송하지 않는다. 응답이 끊기면 같은 request_id의 저장 여부를 조회한다.
- 맵 충돌·저장 조건 거절은 반영하지 않고 다시 요청하도록 안내한다(자동 재구성 없음).
"""

import asyncio
from typing import Protocol

import httpx
from pydantic import ValidationError

from features.experience_agent.agent.agent import ExecutionStoppedError
from features.experience_agent.agent.state import AgentState
from features.experience_agent.errors import MapVersionConflictError
from features.experience_agent.integrations.backend import (
    ActivityVersionConflictError,
    BackendCommitError,
    CommitRecoveryResult,
)
from features.experience_agent.integrations.contracts import (
    CommitAddItem,
    CommitDeleteItem,
    CommitItem,
    CommitMoveItem,
    CommitRequest,
    CommitResult,
    CommitUpdateItem,
)

_ITEM_MODELS = {
    "add": CommitAddItem,
    "update": CommitUpdateItem,
    "delete": CommitDeleteItem,
    "move": CommitMoveItem,
}


class MapCommitter(Protocol):
    """메인 서버 저장 API. ExperienceMapMainClient가 이 형식을 따른다."""

    async def commit(
        self,
        *,
        user_id: str,
        request_id: str,
        base_map_version: int,
        items: list[CommitItem],
        activity_id: str | None = None,
        base_activity_version: int | None = None,
    ) -> CommitResult: ...

    async def get_commit(self, request_id: str) -> CommitRecoveryResult: ...


class CommitUnknownError(ExecutionStoppedError):
    """저장 여부를 확인하지 못함. 요청을 실패로 닫지 않고 나중에 다시 확인한다."""


def build_commit_request(state: AgentState) -> CommitRequest:
    """변경안을 메인 서버 저장 요청으로 바꾼다. 저장 형식에 없는 내부 필드는 보내지 않는다."""
    items = []
    for item in state.draft.items:
        model = _ITEM_MODELS.get(str(item.get("action")))
        if model is None:
            raise ExecutionStoppedError(
                "invalid_draft", "변경안 형식이 올바르지 않아 맵에 반영하지 않았습니다."
            )
        items.append(
            {
                key: value
                for key, value in item.items()
                if key in model.model_fields and value is not None
            }
        )
    request, activity = state.request, state.activity
    try:
        return CommitRequest.model_validate(
            {
                "user_id": request.user_id,
                "request_id": request.request_id,
                "base_map_version": activity.map_version,
                "activity_id": request.activity_id,
                "base_activity_version": activity.activity_version,
                "items": items,
            }
        )
    except ValidationError:
        raise ExecutionStoppedError(
            "invalid_draft", "변경안 형식이 올바르지 않아 맵에 반영하지 않았습니다."
        ) from None


async def send_commit(committer: MapCommitter, request: CommitRequest) -> CommitResult:
    """한 번만 전송한다. 취소돼도 전송 중인 요청은 끝까지 보내 결과 확인이 가능하게 한다."""
    task = asyncio.ensure_future(
        committer.commit(
            user_id=request.user_id,
            request_id=str(request.request_id),
            base_map_version=request.base_map_version,
            items=list(request.items),
            activity_id=request.activity_id,
            base_activity_version=request.base_activity_version,
        )
    )
    try:
        return await asyncio.shield(task)
    except (ActivityVersionConflictError, MapVersionConflictError):
        raise ExecutionStoppedError(
            "commit_conflict",
            "저장하는 사이 맵 내용이 바뀌어 반영하지 않았습니다. 다시 요청해 주세요.",
        ) from None
    except BackendCommitError as error:
        if error.details is None:
            # 형식 없는 서버 오류는 실제 반영 여부를 알 수 없으므로 확인한다.
            return await confirm_commit(committer, request)
        raise ExecutionStoppedError(
            "commit_rejected", "맵 저장 조건에 맞지 않아 반영하지 않았습니다. 다시 요청해 주세요."
        ) from None
    except asyncio.CancelledError:
        raise
    except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
        # 연결·연결 대기 단계에서 실패해 POST가 전송되지 않았다.
        raise ExecutionStoppedError(
            "commit_not_applied", "저장 서버에 연결하지 못했습니다. 다시 시도해 주세요."
        ) from None
    except Exception:
        # 응답 유실·시간 초과·응답 형식 오류는 서버에서 이미 저장됐을 수 있다.
        return await confirm_commit(committer, request)


async def confirm_commit(committer: MapCommitter, request: CommitRequest) -> CommitResult:
    """같은 request_id의 실제 저장 여부를 조회한다."""
    try:
        found = await committer.get_commit(str(request.request_id))
    except asyncio.CancelledError:
        raise
    except Exception:
        raise CommitUnknownError(
            "commit_check_required", "저장 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요."
        ) from None
    if found.committed and found.result is not None:
        return found.result
    raise CommitUnknownError(
        "commit_check_required", "저장 결과를 아직 확인하지 못했습니다. 잠시 후 다시 확인해 주세요."
    )


__all__ = [
    "CommitUnknownError",
    "MapCommitter",
    "build_commit_request",
    "confirm_commit",
    "send_commit",
]
