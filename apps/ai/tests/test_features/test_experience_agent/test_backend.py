"""프로그램 설명: 경험정리 커밋·결과 조회 클라이언트 검증

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | 백엔드 검증 이관·UUID 복구·오류 원인별 검사 보완 [FO-246] |
| 2026.12.15 | 최진혁 | 인증·설정 검증 참조 전환 [FO-246] |
| 2026.12.15 | 최진혁 | FO-245: 폐기한 사용량 복구 전용 테스트 제거 |

경험정리 메인 서버 커밋 API 클라이언트 테스트
"""

from typing import Any
from uuid import UUID

import httpx
import pytest
from pydantic import ValidationError

from common.http_client import MainServerError
from features.experience_agent.errors import (
    CommitRequestIdReusedError,
    MapNotInitializedError,
    MapVersionConflictError,
)
from features.experience_agent.integrations.backend import (
    COMMIT_PATH,
    COMMIT_RECOVERY_PATH,
    ActivityVersionConflictError,
    BackendCommitError,
    ExperienceMapMainClient,
)
from features.experience_agent.integrations.contracts import (
    CommitAddItem,
    CommitDeleteItem,
    CommitMoveItem,
    CommitUpdateItem,
    ExplicitRequest,
)


def response(status_code: int, payload: dict) -> httpx.Response:
    """mock transport용 JSON 응답"""
    return httpx.Response(status_code, json=payload, request=httpx.Request("POST", "https://main"))


def commit_payload() -> dict:
    return {
        "request_id": "550e8400-e29b-41d4-a716-446655440000",
        "previous_version": 42,
        "map_version": 43,
        "applied": [{"item_id": "it_1", "block_id": "3701", "path": "경험 > 문제해결"}],
    }


def commit_item() -> CommitAddItem:
    return CommitAddItem(item_id="it_1", parent_id="3021", content="원인을 분석했습니다.")


class CatalogStub:
    def __init__(self) -> None:
        self.refresh_calls = 0

    async def refresh(self):
        self.refresh_calls += 1


@pytest.mark.asyncio
async def test_commit_posts_contract_payload_without_generic_retry():
    """명세의 request body를 한 번만 보내고 성공 응답을 SSE 모델로 보완한다."""
    calls: list[tuple[str, str, dict]] = []

    async def request(method, path, **kwargs):
        calls.append((method, path, kwargs["json"]))
        return response(200, commit_payload())

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())

    result = await client.commit(
        user_id="123",
        request_id="550e8400-e29b-41d4-a716-446655440000",
        base_map_version=42,
        items=[commit_item()],
    )

    assert result.map_version == 43
    assert result.revert_to_version == 42
    assert result.can_revert is True
    assert calls == [
        (
            "POST",
            COMMIT_PATH,
            {
                "user_id": "123",
                "request_id": "550e8400-e29b-41d4-a716-446655440000",
                "base_map_version": 42,
                "items": [
                    {
                        "item_id": "it_1",
                        "action": "add",
                        "parent_id": "3021",
                        "content": "원인을 분석했습니다.",
                    }
                ],
            },
        )
    ]


@pytest.mark.asyncio
async def test_unknown_slot_refreshes_catalog_and_retries_exactly_once():
    """unknown_slot_id만 카탈로그를 갱신하고 한 번 더 시도한다."""
    calls = 0
    catalog = CatalogStub()

    async def request(method, path, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            return response(422, {"code": "unknown_slot_id", "message": "알 수 없는 슬롯"})
        return response(200, commit_payload())

    client = ExperienceMapMainClient(request=request, catalog_client=catalog)

    assert (
        await client.commit(
            user_id="123",
            request_id="550e8400-e29b-41d4-a716-446655440000",
            base_map_version=42,
            items=[commit_item()],
        )
    ).map_version == 43
    assert calls == 2
    assert catalog.refresh_calls == 1


@pytest.mark.asyncio
async def test_unknown_slot_second_failure_is_not_retried_again():
    """강제 갱신 뒤에도 unknown_slot_id면 세 번째 POST는 보내지 않는다."""
    calls = 0
    catalog = CatalogStub()

    async def request(method, path, **kwargs):
        nonlocal calls
        calls += 1
        return response(422, {"code": "unknown_slot_id"})

    client = ExperienceMapMainClient(request=request, catalog_client=catalog)

    with pytest.raises(Exception, match="카탈로그"):
        await client.commit(
            user_id="123",
            request_id="550e8400-e29b-41d4-a716-446655440000",
            base_map_version=42,
            items=[commit_item()],
        )

    assert calls == 2
    assert catalog.refresh_calls == 1


@pytest.mark.asyncio
async def test_maps_version_conflict_with_current_version():
    async def request(method, path, **kwargs):
        return response(409, {"code": "map_version_conflict", "current_map_version": 45})

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())

    with pytest.raises(MapVersionConflictError) as exc_info:
        await client.commit(
            user_id="123",
            request_id="550e8400-e29b-41d4-a716-446655440000",
            base_map_version=42,
            items=[commit_item()],
        )

    assert exc_info.value.current_map_version == 45


@pytest.mark.asyncio
async def test_maps_main_server_version_conflict_envelope():
    """메인 서버의 errorCode/reason/details camelCase 오류 응답을 해석한다."""

    async def request(method, path, **kwargs):
        return response(
            409,
            {
                "isSuccess": False,
                "error": {
                    "errorCode": "EXPERIENCE_MAP4091",
                    "reason": "경험 맵 버전이 충돌했습니다.",
                    "details": {"currentMapVersion": "45"},
                    "path": "/api/v1/experience-map/commit",
                },
                "result": None,
            },
        )

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())

    with pytest.raises(MapVersionConflictError) as exc_info:
        await client.commit(
            user_id="123",
            request_id="550e8400-e29b-41d4-a716-446655440000",
            base_map_version=42,
            items=[commit_item()],
        )

    assert exc_info.value.current_map_version == 45


@pytest.mark.asyncio
async def test_main_server_unknown_slot_envelope_refreshes_catalog():
    """메인 서버의 unknown slot 오류도 카탈로그 갱신 분기로 연결한다."""
    calls = 0
    catalog = CatalogStub()

    async def request(method, path, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            return response(
                422,
                {
                    "isSuccess": False,
                    "error": {
                        "errorCode": "EXPERIENCE_MAP4223",
                        "reason": "알 수 없는 슬롯입니다.",
                    },
                    "result": None,
                },
            )
        return response(200, commit_payload())

    client = ExperienceMapMainClient(request=request, catalog_client=catalog)

    result = await client.commit(
        user_id="123",
        request_id="550e8400-e29b-41d4-a716-446655440000",
        base_map_version=42,
        items=[commit_item()],
    )

    assert result.map_version == 43
    assert calls == 2
    assert catalog.refresh_calls == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("code", "error_type"),
    [
        ("request_id_reused", CommitRequestIdReusedError),
        ("map_not_initialized", MapNotInitializedError),
    ],
)
async def test_maps_typed_commit_errors(code, error_type):
    async def request(method, path, **kwargs):
        return response(409, {"code": code})

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())

    with pytest.raises(error_type):
        await client.commit(
            user_id="123",
            request_id="550e8400-e29b-41d4-a716-446655440000",
            base_map_version=42,
            items=[commit_item()],
        )


@pytest.mark.asyncio
async def test_get_commit_recovers_completed_result():
    async def request(method, path, **kwargs):
        assert method == "GET"
        assert path == COMMIT_RECOVERY_PATH.format(
            request_id="550e8400-e29b-41d4-a716-446655440000"
        )
        return response(200, {"committed": True, "result": commit_payload()})

    result = await ExperienceMapMainClient(
        request=request, catalog_client=CatalogStub()
    ).get_commit("550e8400-e29b-41d4-a716-446655440000")

    assert result.committed is True
    assert result.result.map_version == 43


@pytest.mark.asyncio
async def test_get_commit_reports_not_committed():
    async def request(method, path, **kwargs):
        return response(200, {"committed": False})

    result = await ExperienceMapMainClient(
        request=request, catalog_client=CatalogStub()
    ).get_commit("request")

    assert result.committed is False
    assert result.result is None


@pytest.mark.asyncio
async def test_invalid_success_response_raises_main_server_error():
    async def request(method, path, **kwargs):
        return response(200, {"unexpected": True})

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())

    with pytest.raises(MainServerError) as exc_info:
        await client.commit(
            user_id="123",
            request_id="550e8400-e29b-41d4-a716-446655440000",
            base_map_version=42,
            items=[commit_item()],
        )

    assert exc_info.value.status_code == 502


# ===== 새 백엔드 저장 계약 =====


def new_commit_payload() -> dict:
    """현재 메인 서버 DTO의 응답. can_revert는 제공하지 않는다."""
    return {
        **commit_payload(),
        "activity_id": "200",
        "previous_activity_version": 7,
        "activity_version": 8,
        "applied": [
            {
                "item_id": "move_1",
                "action": "move",
                "block_id": "401",
                "path": "프로젝트 > 인턴 > 담당업무 > 분석",
            }
        ],
    }


def new_add_commit_payload() -> dict[str, Any]:
    """it_1 추가 요청과 일치하는 정상 반영 응답을 만든다."""
    payload = new_commit_payload()
    payload["applied"] = [
        {"item_id": "it_1", "action": "add", "block_id": "3701", "path": "경험 > 문제해결"}
    ]
    return payload


def failure_details(code: str, recovery: str, item_id: str | None = "it_1") -> dict:
    return {
        "item_id": item_id,
        "code": code,
        "reason": "작업을 적용할 수 없습니다.",
        "required_condition": "현재 활동과 작업을 다시 확인해야 합니다.",
        "recovery": recovery,
    }


@pytest.mark.asyncio
async def test_new_commit_transmits_activity_versions_move_and_user_evidence():
    """DTO의 십진 메시지 ID·배치·활동 버전을 유실 없이 보내고 반환값을 SSE에도 보존한다."""
    from app.schemas.experience_map import CommitResultEvent

    calls = []

    async def request(method, path, **kwargs):
        calls.append(kwargs["json"])
        return response(200, {"isSuccess": True, "result": new_commit_payload()})

    item = CommitMoveItem(
        item_id="move_1",
        target_id="401",
        parent_id="300",
        placement="after",
        after_id="402",
        explicit_request=ExplicitRequest(message_id="1024", quote="분석을 리서치 뒤로 옮겨줘"),
    )
    result = await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
        user_id="123",
        request_id=commit_payload()["request_id"],
        base_map_version=42,
        activity_id="200",
        base_activity_version=7,
        items=[item],
    )
    assert calls == [
        {
            "user_id": "123",
            "request_id": commit_payload()["request_id"],
            "base_map_version": 42,
            "activity_id": "200",
            "base_activity_version": 7,
            "items": [
                {
                    "item_id": "move_1",
                    "action": "move",
                    "target_id": "401",
                    "parent_id": "300",
                    "placement": "after",
                    "after_id": "402",
                    "explicit_request": {
                        "message_id": "1024",
                        "quote": "분석을 리서치 뒤로 옮겨줘",
                    },
                }
            ],
        }
    ]
    assert result.previous_version == 42 and result.map_version == 43
    assert result.previous_activity_version == 7 and result.activity_version == 8
    assert result.can_revert is False  # 저장 성공만으로 현재 복원 가능 여부를 추측하지 않는다.
    event = CommitResultEvent(result=result).model_dump()["result"]
    assert event["activity_id"] == "200" and event["activity_version"] == 8
    assert event["applied"][0]["action"] == "move"


@pytest.mark.asyncio
async def test_new_commit_transmits_rename_custom_category_and_delete():
    calls = []
    evidence = ExplicitRequest(
        message_id="1024", quote="이름을 바꾸고 협업 분류를 만든 뒤 기존 내용을 지워줘"
    )

    async def request(method, path, **kwargs):
        calls.append(kwargs["json"])
        raw = new_commit_payload()
        raw["applied"] = [
            {
                "item_id": item["item_id"],
                "action": item["action"],
                "block_id": item.get("target_id", "999"),
                "path": "프로젝트 > 활동 > 대상",
            }
            for item in kwargs["json"]["items"]
        ]
        return response(200, raw)

    await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
        user_id="123",
        request_id=commit_payload()["request_id"],
        base_map_version=42,
        activity_id="200",
        base_activity_version=7,
        items=[
            CommitUpdateItem(
                item_id="rename", target_id="200", content="연구소 인턴", explicit_request=evidence
            ),
            CommitAddItem(
                item_id="category",
                parent_id="200",
                content="협업 경험",
                placement="first",
                explicit_request=evidence,
            ),
            CommitDeleteItem(item_id="delete", target_id="403", explicit_request=evidence),
        ],
    )
    items = calls[0]["items"]
    assert items[0]["explicit_request"]["message_id"] == "1024"
    assert items[1]["content"] == "협업 경험" and "category_name" not in items[1]
    assert items[1]["explicit_request"]["message_id"] == "1024"
    assert items[2]["explicit_request"]["quote"] == evidence.quote


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "versions",
    [
        {"activity_id": "200"},
        {"base_activity_version": 7},
        {"activity_id": "200", "base_activity_version": True},
    ],
)
async def test_incomplete_or_invalid_activity_version_never_calls_backend(versions):
    calls = []

    async def request(*args, **kwargs):
        calls.append(kwargs)
        return response(200, new_commit_payload())

    with pytest.raises(ValidationError):
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            items=[commit_item()],
            **versions,
        )
    assert calls == []


@pytest.mark.asyncio
async def test_activity_conflict_preserves_current_versions_without_resending():
    details = {
        **failure_details("ACTIVITY_VERSION_CONFLICT", "refresh", None),
        "activity_id": "200",
        "currentMapVersion": 45,
        "currentActivityVersion": 9,
    }
    error = {"errorCode": "EXPERIENCE_MAP4093", "reason": "활동 버전 충돌", "details": details}
    calls = []

    async def request(method, path, **kwargs):
        calls.append(kwargs["json"])
        return response(409, {"isSuccess": False, "error": error, "result": None})

    with pytest.raises(ActivityVersionConflictError) as exc:
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert len(calls) == 1
    assert exc.value.status_code == 409 and exc.value.backend_code == "EXPERIENCE_MAP4093"
    assert exc.value.error == error
    assert exc.value.details.recovery == "refresh"
    assert exc.value.details.current_activity_version == 9
    assert exc.value.details.current_map_version == 45


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("code", "recovery", "status"),
    [
        ("CONTENT_TOO_LONG", "repair", 422),
        ("SECTION_ALREADY_EXISTS", "refresh", 422),
        ("EXPLICIT_REQUEST_REQUIRED", "ask_user", 422),
        ("PROTECTED_CATEGORY", "stop", 422),
        ("ACTIVITY_DELETED", "stop", 410),
        ("REQUEST_CANCELLED", "stop", 410),
    ],
)
async def test_structured_failure_keeps_item_condition_and_recovery(code, recovery, status):
    details = {**failure_details(code, recovery), "maxLength": 500}
    error = {
        "errorCode": "EXPERIENCE_MAP4101" if status == 410 else "BLOCK422",
        "reason": "실패",
        "details": details,
    }
    calls = []

    async def request(*args, **kwargs):
        calls.append(kwargs)
        return response(status, {"isSuccess": False, "error": error})

    with pytest.raises(BackendCommitError) as exc:
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert len(calls) == 1 and exc.value.status_code == status
    assert exc.value.details.code == code and exc.value.details.item_id == "it_1"
    assert exc.value.details.recovery == recovery
    assert exc.value.details.required_condition == details["required_condition"]
    assert exc.value.details.model_extra["maxLength"] == 500
    assert exc.value.error == error


@pytest.mark.asyncio
async def test_structured_unknown_slot_returns_repair_without_blind_retry():
    catalog = CatalogStub()
    details = failure_details("UNKNOWN_SLOT_ID", "repair")
    calls = []

    async def request(*args, **kwargs):
        calls.append(kwargs)
        return response(422, {"errorCode": "EXPERIENCE_MAP4223", "details": details})

    with pytest.raises(BackendCommitError):
        await ExperienceMapMainClient(request=request, catalog_client=catalog).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert len(calls) == 1 and catalog.refresh_calls == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("transport_error", [httpx.ReadTimeout, httpx.ConnectError])
async def test_ambiguous_transport_failure_does_not_retry_or_claim_success(transport_error):
    calls = []

    async def request(*args, **kwargs):
        calls.append(kwargs)
        raise transport_error("test transport interrupted")

    with pytest.raises(transport_error):
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert len(calls) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("historical", [False, True])
async def test_commit_lookup_keeps_saved_versions_and_handles_historical_missing_values(historical):
    raw = commit_payload() if historical else new_commit_payload()

    async def request(method, path, **kwargs):
        assert method == "GET"
        return response(200, {"isSuccess": True, "result": {"committed": True, "result": raw}})

    recovered = await ExperienceMapMainClient(
        request=request, catalog_client=CatalogStub()
    ).get_commit(raw["request_id"])
    assert recovered.committed is True
    assert recovered.result.map_version == 43
    if historical:
        assert recovered.result.activity_version is None
        assert recovered.result.previous_activity_version is None
        assert "activity_version" not in recovered.result.model_dump()
    else:
        assert recovered.result.activity_version == 8
        assert recovered.result.previous_activity_version == 7


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("mutation", "message"),
    [
        ({"request_id": "550e8400-e29b-41d4-a716-446655440001"}, "요청 ID가 일치"),
        ({"activity_id": "999"}, "활동 ID·활동 버전"),
        ({"previous_activity_version": None}, "활동 ID·활동 버전"),
        ({"activity_version": None}, "활동 ID·활동 버전"),
    ],
)
async def test_new_commit_rejects_mismatched_or_missing_identity_versions(
    mutation: dict[str, Any], message: str
) -> None:
    """정상 applied를 유지한 채 변조한 ID·버전의 원인으로만 실패해야 한다."""

    async def request(*args: Any, **kwargs: Any) -> httpx.Response:
        return response(200, {**new_add_commit_payload(), **mutation})

    with pytest.raises(MainServerError, match=message) as exc:
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert exc.value.status_code == 502


@pytest.mark.asyncio
async def test_new_commit_accepts_matching_identity_versions_and_applied() -> None:
    """변조 전 기준 응답은 같은 추가 요청에 정상적으로 성공해야 한다."""

    async def request(*args: Any, **kwargs: Any) -> httpx.Response:
        return response(200, new_add_commit_payload())

    result = await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
        user_id="123",
        request_id=commit_payload()["request_id"],
        base_map_version=42,
        activity_id="200",
        base_activity_version=7,
        items=[commit_item()],
    )
    assert result.request_id == commit_payload()["request_id"]
    assert result.activity_id == "200"
    assert result.previous_activity_version == 7 and result.activity_version == 8
    assert [(item.item_id, item.action) for item in result.applied] == [("it_1", "add")]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("requested_id", "returned_id"),
    [
        ("550E8400-E29B-41D4-A716-446655440000", "550e8400-e29b-41d4-a716-446655440000"),
        ("550e8400-e29b-41d4-a716-446655440000", "550E8400-E29B-41D4-A716-446655440000"),
        ("550E8400-E29B-41D4-A716-446655440000", None),
    ],
)
async def test_commit_and_lookup_accept_equivalent_uuid_representations(
    requested_id: str, returned_id: str | None
) -> None:
    """대소문자가 다른 동일 UUID와 과거 응답의 ID 생략을 저장·복구에서 허용한다."""
    calls: list[str] = []

    async def request(method: str, path: str, **kwargs: Any) -> httpx.Response:
        calls.append(method)
        payload = new_add_commit_payload()
        if returned_id is None:
            payload.pop("request_id")
        else:
            payload["request_id"] = returned_id
        if method == "GET":
            assert path == COMMIT_RECOVERY_PATH.format(request_id=requested_id)
            return response(200, {"committed": True, "result": payload})
        assert method == "POST" and path == COMMIT_PATH
        assert kwargs["json"]["request_id"] == str(UUID(requested_id))
        return response(200, payload)

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())
    saved = await client.commit(
        user_id="123",
        request_id=requested_id,
        base_map_version=42,
        activity_id="200",
        base_activity_version=7,
        items=[commit_item()],
    )
    recovered = await client.get_commit(requested_id)
    assert recovered.committed is True and recovered.result is not None
    assert UUID(saved.request_id) == UUID(recovered.result.request_id) == UUID(requested_id)
    assert saved.activity_version == recovered.result.activity_version == 8
    assert saved.map_version == recovered.result.map_version == 43
    assert calls == ["POST", "GET"]


@pytest.mark.asyncio
async def test_commit_lookup_rejects_a_different_uuid() -> None:
    """UUID를 정규화해도 다른 요청의 저장 결과는 받아들이지 않는다."""

    async def request(*args: Any, **kwargs: Any) -> httpx.Response:
        payload = new_add_commit_payload()
        payload["request_id"] = "550e8400-e29b-41d4-a716-446655440001"
        return response(200, {"committed": True, "result": payload})

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())
    with pytest.raises(MainServerError, match="요청 ID가 일치") as exc:
        await client.get_commit(commit_payload()["request_id"].upper())
    assert exc.value.status_code == 502


@pytest.mark.asyncio
@pytest.mark.parametrize("returned_id", ["invalid-uuid", None, 123, [], {}])
async def test_commit_lookup_rejects_malformed_response_uuid(returned_id: Any) -> None:
    """잘못된 응답 ID는 UUID 파싱 예외를 노출하지 않고 502로 처리한다."""

    async def request(*args: Any, **kwargs: Any) -> httpx.Response:
        payload = {**new_add_commit_payload(), "request_id": returned_id}
        return response(200, {"committed": True, "result": payload})

    client = ExperienceMapMainClient(request=request, catalog_client=CatalogStub())
    with pytest.raises(MainServerError, match="요청 ID 형식") as exc:
        await client.get_commit(commit_payload()["request_id"])
    assert exc.value.status_code == 502


@pytest.mark.asyncio
async def test_new_commit_accepts_changed_map_version_without_rewriting_saved_versions():
    """다른 활동이 맵 버전을 올렸어도 응답은 실제 저장 시점의 버전을 그대로 보존한다."""

    async def request(method, path, **kwargs):
        raw = new_commit_payload()
        raw.update(previous_version=44, map_version=45)
        raw["applied"] = [
            {"item_id": "it_1", "action": "add", "block_id": "999", "path": "그룹 > 활동 > 내용"}
        ]
        return response(200, raw)

    result = await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
        user_id="123",
        request_id=commit_payload()["request_id"],
        base_map_version=42,
        activity_id="200",
        base_activity_version=7,
        items=[commit_item()],
    )
    assert result.previous_version == 44 and result.map_version == 45
    assert result.previous_activity_version == 7 and result.activity_version == 8


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "applied",
    [
        [],
        [{"item_id": "other", "action": "add", "block_id": "999", "path": "내용"}],
        [{"item_id": "it_1", "action": "move", "block_id": "999", "path": "내용"}],
    ],
)
async def test_new_commit_does_not_accept_incomplete_or_wrong_applied_result(applied):
    async def request(*args, **kwargs):
        return response(200, {**new_commit_payload(), "applied": applied})

    with pytest.raises(MainServerError) as exc:
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert exc.value.status_code == 502


@pytest.mark.asyncio
async def test_malformed_failure_details_preserve_raw_error_without_inventing_recovery():
    error = {
        "errorCode": "CUSTOM422",
        "reason": "실패",
        "details": {"code": "NEW_ERROR", "recovery": "unknown"},
    }

    async def request(*args, **kwargs):
        return response(422, {"error": error})

    with pytest.raises(BackendCommitError) as exc:
        await ExperienceMapMainClient(request=request, catalog_client=CatalogStub()).commit(
            user_id="123",
            request_id=commit_payload()["request_id"],
            base_map_version=42,
            activity_id="200",
            base_activity_version=7,
            items=[commit_item()],
        )
    assert exc.value.error == error and exc.value.details is None
