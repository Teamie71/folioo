"""프로그램 설명: 기존 checkpoint의 경험 후보 선택 대기 조회

작성자: 최진혁
최초 작성일: 2026.12.20
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 실행권 만료와 별개인 선택 대기 읽기 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 제출 시 주변 원문 준비, 선택한 모든 인용의 후보 경계 검사 [FO-252] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 `selection_waiting.py`에서 `tools/experience_organize/selection_waiting.py`로 이동 [FO-252] |

서버가 인증·현재 활동 조회와 원문 접근 검사를 제공해야 하며 실행을 재개하지 않는다.
"""

import hashlib
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from pydantic import ValidationError

from features.experience_agent.agent.checkpoint import CheckpointGraph, checkpoint_config
from features.experience_agent.agent.context import (
    AttachmentReference,
    ContextRequest,
    CurrentActivity,
)
from features.experience_agent.agent.state import AgentState, SourceEvidence
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.models import RequestRow
from features.experience_agent.tools.experience_organize.contracts import (
    ExperienceSelection,
    SelectionSubmission,
)
from features.experience_agent.tools.experience_organize.selection.selection import (
    _selection_from_work,
)
from features.experience_agent.tools.experience_organize.selection.selection_public import (
    SelectionRequiredEvent,
    selection_required_event,
)
from features.experience_agent.tools.experience_organize.sources.context import (
    SelectedContext,
    selected_context,
    selection_boundary_issues,
)
from features.experience_agent.tools.experience_organize.sources.evidence import selected_evidence


@dataclass(frozen=True)
class ClaimedSelection:
    """실행권과 선택한 원문 구간. 서버 내부에서만 사용한다."""

    request: RequestRow
    evidence: tuple[SourceEvidence, ...]
    context: SelectedContext


def _selection_fingerprint(
    selection: ExperienceSelection, sources: tuple[SourceEvidence, ...]
) -> str:
    """서버 내부에서 같은 선택 ID가 같은 내용인지 확인한다."""
    source_ids = {ref for candidate in selection.candidates for ref in candidate.source_refs}
    payload = {
        "selection": selection.model_dump(mode="json"),
        "sources": [
            source.model_dump(mode="json")
            for source in sorted(sources, key=lambda s: s.source_id)
            if source.source_id in source_ids
        ],
    }
    value = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


async def _load_waiting_selection_snapshot(
    graph: CheckpointGraph,
    repository: ExperienceRepository,
    *,
    request: ContextRequest,
    activity: CurrentActivity,
    verify_sources: Callable[[tuple[SourceEvidence, ...]], Awaitable[bool]],
    accepted_submission: SelectionSubmission | None = None,
) -> tuple[SelectionRequiredEvent, str, str] | None:
    """서버 인증과 현재 원문 접근을 확인한 뒤 표시 가능한 선택만 읽는다."""
    if (request.user_id, request.activity_id) != (activity.user_id, activity.activity_id):
        raise ValueError("현재 요청과 활동 소속이 일치하지 않습니다.")

    async def current_row():
        session = await repository.sessions.get_session(request.user_id, str(request.session_id))
        row = await repository.requests.get_request(request.user_id, str(request.request_id))
        if (
            session is None
            or row is None
            or session.block_id != request.activity_id
            or row.session_id != str(request.session_id)
            or row.status != "running"
            or row.cancel_requested
            or row.base_activity_version != activity.activity_version
        ):
            return None
        marker = (row.input_meta or {}).get("selection_submission")
        if marker is not None:
            if (
                accepted_submission is None
                or not isinstance(marker, dict)
                or set(marker) != {"selection_id", "candidate_ids", "checkpoint_id", "fingerprint"}
                or marker.get("selection_id") != str(accepted_submission.selection_id)
                or marker.get("candidate_ids") != sorted(accepted_submission.candidate_ids)
                or not isinstance(marker.get("checkpoint_id"), str)
                or not marker["checkpoint_id"]
                or not isinstance(marker.get("fingerprint"), str)
            ):
                return None
        return row

    before = await current_row()
    if before is None:
        return None
    try:
        snapshot = await graph.aget_state(checkpoint_config(request))
        state = AgentState.model_validate(snapshot.values)
        message = await repository.messages.get_message(
            request.user_id, str(request.session_id), str(request.request_id)
        )
        attachments = (
            tuple(AttachmentReference.model_validate(item) for item in message.attachments)
            if message
            else ()
        )
        saved = snapshot.config.get("configurable", {})
        accepted_marker = (before.input_meta or {}).get("selection_submission")
        if (
            state.request != request
            or state.request_hash != before.request_hash
            or state.phase != "awaiting_input"
            or state.commit_request is not None
            or state.commit_result is not None
            or state.activity.activity_version != activity.activity_version
            or before.base_map_version != state.activity.map_version
            or message is None
            or message.id != request.message_id
            or message.user_message != request.user_message
            or message.status != "running"
            or attachments != request.attachments
            or saved.get("thread_id") != checkpoint_config(request)["configurable"]["thread_id"]
            or saved.get("checkpoint_ns", "") != ""
            or not isinstance(saved.get("checkpoint_id"), str)
            or not saved.get("checkpoint_id")
            or (
                accepted_marker is not None
                and accepted_marker["checkpoint_id"] != saved.get("checkpoint_id")
            )
        ):
            return None
        matches = [
            item
            for item in state.active_work
            if item.kind == "selection" and item.status == "active"
        ]
        if len(matches) != 1:
            return None
        work = matches[0]
        if work.request_id != request.request_id:
            return None
        selection = _selection_from_work(work)
        if work.activity_version != activity.activity_version:
            return None
        selection.validate_sources(state.sources)
        fingerprint = _selection_fingerprint(selection, state.sources)
        offers = (before.input_meta or {}).get("selection_offers")
        if accepted_submission is not None:
            if (
                not isinstance(offers, dict)
                or offers.get(str(selection.selection_id)) != fingerprint
                or (before.input_meta or {}).get("active_selection_id")
                != str(selection.selection_id)
            ):
                return None
            if accepted_marker is not None and accepted_marker["fingerprint"] != fingerprint:
                return None
        selected_ids = (
            set(accepted_submission.candidate_ids) if accepted_submission is not None else None
        )
        if accepted_submission is not None and (
            selection.selection_id != accepted_submission.selection_id
            or selected_ids - {candidate.candidate_id for candidate in selection.candidates}
        ):
            return None
        used_ids = {
            ref
            for candidate in selection.candidates
            if selected_ids is None or candidate.candidate_id in selected_ids
            for ref in candidate.source_refs
        }
        sources = tuple(source for source in state.sources if source.source_id in used_ids)
        if not await verify_sources(sources):
            return None
        previously_accepted = (before.input_meta or {}).get("selection_submission") is not None
        if previously_accepted and accepted_submission is not None:
            event = SelectionRequiredEvent(
                request_id=work.request_id,
                activity_id=work.activity_id,
                activity_name=activity.name,
                expires_at=selection.expires_at,
                selection_id=selection.selection_id,
                candidates=[
                    {"candidate_id": c.candidate_id, "summary": c.summary}
                    for c in selection.candidates
                ],
            )
        else:
            event = selection_required_event(
                work,
                request=request,
                activity=activity,
                now=datetime.now(UTC),
            )
        if accepted_submission is not None and (
            event.selection_id != accepted_submission.selection_id
            or set(accepted_submission.candidate_ids)
            - {item.candidate_id for item in event.candidates}
        ):
            return None
    except (ValidationError, ValueError, TypeError, KeyError):
        return None
    if accepted_submission is None:
        registered = await repository.requests.record_selection_offer(
            request.user_id,
            str(request.session_id),
            str(request.request_id),
            request_hash=before.request_hash,
            activity_id=activity.activity_id,
            activity_version=activity.activity_version,
            selection_id=selection.selection_id,
            fingerprint=fingerprint,
            expires_at=event.expires_at,
            expected_active_id=(before.input_meta or {}).get("active_selection_id"),
        )
        if not registered:
            return None
        latest_snapshot = await graph.aget_state(checkpoint_config(request))
        if (
            latest_snapshot.config.get("configurable", {}).get("checkpoint_id")
            != saved["checkpoint_id"]
        ):
            return None
    after = await current_row()
    if (
        after is None
        or after.request_hash != before.request_hash
        or (after.input_meta or {}).get("selection_submission")
        != (before.input_meta or {}).get("selection_submission")
        or (after.input_meta or {}).get("selection_offers", {}).get(str(selection.selection_id))
        != fingerprint
        or (after.input_meta or {}).get("active_selection_id") != str(selection.selection_id)
        or (not previously_accepted and event.expires_at <= datetime.now(UTC))
    ):
        return None
    return event, saved["checkpoint_id"], fingerprint


async def load_waiting_selection(
    graph: CheckpointGraph,
    repository: ExperienceRepository,
    *,
    request: ContextRequest,
    activity: CurrentActivity,
    verify_sources: Callable[[tuple[SourceEvidence, ...]], Awaitable[bool]],
    accepted_submission: SelectionSubmission | None = None,
) -> SelectionRequiredEvent | None:
    """서버 인증과 현재 원문 접근을 확인한 뒤 표시 가능한 선택만 읽는다."""
    result = await _load_waiting_selection_snapshot(
        graph,
        repository,
        request=request,
        activity=activity,
        verify_sources=verify_sources,
        accepted_submission=accepted_submission,
    )
    return result[0] if result is not None else None


async def claim_waiting_selection(
    graph: CheckpointGraph,
    repository: ExperienceRepository,
    *,
    request: ContextRequest,
    activity: CurrentActivity,
    submission: SelectionSubmission,
    verify_sources: Callable[[tuple[SourceEvidence, ...]], Awaitable[bool]],
) -> ClaimedSelection | None:
    """기존 대기 상태와 원문 접근을 확인한 제출만 원래 요청에서 원자적으로 확보한다."""
    row = await repository.requests.get_request(request.user_id, str(request.request_id))
    if row is None or not row.owner_token:
        return None
    waiting = await _load_waiting_selection_snapshot(
        graph,
        repository,
        request=request,
        activity=activity,
        verify_sources=verify_sources,
        accepted_submission=submission,
    )
    if waiting is None:
        return None
    event, waiting_checkpoint_id, fingerprint = waiting
    try:
        snapshot = await graph.aget_state(checkpoint_config(request))
        if snapshot.config.get("configurable", {}).get("checkpoint_id") != waiting_checkpoint_id:
            return None
        state = AgentState.model_validate(snapshot.values)
        if (
            state.request != request
            or state.request_hash != row.request_hash
            or state.phase != "awaiting_input"
        ):
            return None
        work = [
            item
            for item in state.active_work
            if item.kind == "selection" and item.status == "active"
        ]
        if len(work) != 1:
            return None
        selection = _selection_from_work(work[0])
        if (
            selection.selection_id != event.selection_id
            or selection.request_id != request.request_id
            or selection.activity_version != activity.activity_version
            or selection.expires_at != event.expires_at
        ):
            return None
        evidence = selected_evidence(
            selection=selection, submission=submission, sources=state.sources
        )
        # 첫 주변 구간 페이지만이 아니라 선택한 모든 인용의 후보 경계를 확인한다.
        if selection_boundary_issues(
            selection=selection, submission=submission, sources=state.sources
        ):
            return None
        context = selected_context(
            selection=selection, submission=submission, sources=state.sources
        )
        ids = {item.location["source_ref"] for item in evidence}
        originals = tuple(source for source in state.sources if source.source_id in ids)
        if not await verify_sources(originals):
            return None
    except (ValidationError, ValueError, TypeError, KeyError):
        return None
    claimed = await repository.requests.claim_selection_submission(
        request.user_id,
        str(request.session_id),
        str(request.request_id),
        request_hash=row.request_hash,
        activity_id=activity.activity_id,
        activity_version=activity.activity_version,
        selection_id=event.selection_id,
        checkpoint_id=waiting_checkpoint_id,
        selection_fingerprint=fingerprint,
        selection_expires_at=event.expires_at,
        candidate_ids=submission.candidate_ids,
        expected_owner=row.owner_token,
    )
    if claimed is None:
        return None
    # 요청 테이블과 checkpoint는 다른 DB일 수 있다. 확보 전 읽었던 checkpoint가
    # 그사이 바뀌었다면 어느 단계가 실행됐는지 확정하지 않고 중단한다.
    current = await graph.aget_state(checkpoint_config(request))
    current_id = current.config.get("configurable", {}).get("checkpoint_id")
    original_id = snapshot.config.get("configurable", {}).get("checkpoint_id")
    latest = await repository.requests.get_request(request.user_id, str(request.request_id))
    if (
        not original_id
        or current_id != original_id
        or latest is None
        or latest.owner_token != claimed.owner_token
        or latest.status != "running"
        or latest.cancel_requested
        or latest.lease_expires_at is None
        or latest.lease_expires_at <= datetime.now(UTC)
    ):
        return None
    return ClaimedSelection(request=claimed, evidence=evidence, context=context)
