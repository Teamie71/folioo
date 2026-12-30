"""프로그램 설명: 카카오 콜백 본문 구성·URL 검증·전송 판정 검증

작성자: 미확인
최초 작성일: 미확인
"""

import httpx
import pytest

from features.experience_agent.channels.kakao import callback
from features.experience_agent.channels.kakao.schemas import KakaoTurnRequest

WEB_URL = "https://folioo.example/experience-map"
VALID_URL = "https://bot-api.kakao.com/v1/callback/abc"


# ===== URL 검증 =====


def test_validate_callback_url_accepts_kakao_https():
    callback.validate_callback_url(VALID_URL)


@pytest.mark.parametrize(
    "url",
    [
        "http://bot-api.kakao.com/v1/x",  # https 아님
        "https://evil.example.com/v1/x",  # 허용 호스트 아님
        "https://bot-api.kakao.com.evil.com/x",  # 접미사 위장
        "https://user:pw@bot-api.kakao.com/x",  # 자격증명
        "https://bot-api.kakao.com:8443/x",  # 비표준 포트
        "https://bot-api.kakao.com@evil.com/x",
        "not a url",
    ],
)
def test_validate_callback_url_rejects(url):
    with pytest.raises(ValueError) as exc_info:
        callback.validate_callback_url(url)
    assert url not in str(exc_info.value)  # 오류 메시지에 URL 을 싣지 않는다


def test_allowed_hosts_are_configurable(monkeypatch):
    monkeypatch.setenv("KAKAO_CALLBACK_ALLOWED_HOSTS", "stub.local, bot-api.kakao.com")
    callback.validate_callback_url("https://stub.local/cb")


# ===== 본문 구성 =====


def test_summary_is_truncated_to_1000_chars():
    summary = callback.build_summary("가" * 1500)
    assert len(summary) == 1000
    assert summary.endswith("…")


def test_summary_joins_and_skips_empty():
    assert callback.build_summary("첫째", None, " ", "둘째") == "첫째\n\n둘째"


def test_summary_has_default_when_empty():
    assert callback.build_summary(None, "") == callback.EMPTY_SUMMARY


def test_success_payload_splits_summary_and_button():
    payload = callback.build_success_payload("요약", WEB_URL)
    outputs = payload["template"]["outputs"]

    assert len(outputs) == 2
    assert outputs[0] == {"simpleText": {"text": "요약"}}
    button = outputs[1]["textCard"]["buttons"][0]
    assert button["action"] == "webLink"
    assert button["webLinkUrl"] == WEB_URL
    # 누르면 메인 서버의 활동 목록이 열린다.
    assert outputs[1]["textCard"]["buttons"][1:] == [
        {"action": "message", "label": "활동 바꾸기", "messageText": "/활동변경"}
    ]
    # 긴 요약이 textCard.description 으로 들어가면 안 된다.
    assert outputs[1]["textCard"]["description"] == callback.SUCCESS_BUTTON_DESCRIPTION


def test_selection_payload_has_buttons_that_answer_with_their_name():
    outputs = callback.build_selection_payload("1. 결제\n2. 검수", "안내")["template"]["outputs"]
    assert outputs[0] == {"simpleText": {"text": "1. 결제\n2. 검수"}}
    assert outputs[1]["textCard"] == {
        "description": "안내",
        "buttons": [
            {"action": "message", "label": "전체 선택", "messageText": "전체 선택"},
            {"action": "message", "label": "작업 취소", "messageText": "작업 취소"},
        ],
    }


def test_failure_payload_has_fixed_text_and_no_revert_button():
    payload = callback.build_failure_payload(WEB_URL)
    card = payload["template"]["outputs"][0]["textCard"]

    assert card["description"] == callback.FAILURE_TEXT
    assert [b["label"] for b in card["buttons"]] == [callback.FAILURE_BUTTON_LABEL]
    assert "되돌리기" not in str(payload)


def test_unknown_payload_does_not_claim_success_or_failure():
    text = callback.build_guide_payload(WEB_URL, callback.UNKNOWN_TEXT)["template"]["outputs"][0][
        "textCard"
    ]["description"]
    assert "오류" not in text and "정리했어요" not in text


# ===== 전송 판정 =====


def _client(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("status_code", "body", "expected"),
    [
        (200, {"status": "SUCCESS"}, "SUCCESS"),
        (200, {"status": "FAIL"}, "FAIL"),  # HTTP 200 만으로 성공이라 보지 않는다
        (200, {"status": "ERROR"}, "FAIL"),
        (200, {"status": "???"}, "UNKNOWN"),
        (200, None, "UNKNOWN"),  # 본문을 읽을 수 없음
        (400, {"status": "FAIL"}, "FAIL"),
        (302, None, "FAIL"),  # 리다이렉트는 따라가지 않는다
        (500, None, "UNKNOWN"),
    ],
)
async def test_send_callback_status(status_code, body, expected):
    def handler(request: httpx.Request) -> httpx.Response:
        if body is None:
            return httpx.Response(status_code, content=b"not json")
        return httpx.Response(status_code, json=body)

    async with _client(handler) as client:
        assert await callback.send_callback(VALID_URL, {"a": 1}, client=client) == expected


@pytest.mark.asyncio
async def test_send_callback_timeout_is_unknown_and_not_retried():
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        raise httpx.ReadTimeout("timeout", request=request)

    async with _client(handler) as client:
        assert await callback.send_callback(VALID_URL, {}, client=client) == "UNKNOWN"
    assert calls == 1  # 도달했을 수 있으므로 재전송하지 않는다


@pytest.mark.asyncio
@pytest.mark.parametrize("error", [httpx.ConnectError, httpx.ConnectTimeout])
@pytest.mark.parametrize(("failures", "expected"), [(1, "SUCCESS"), (2, "FAIL")])
async def test_send_callback_tries_once_more_when_it_cannot_connect(
    monkeypatch, error, failures, expected
):
    monkeypatch.setattr(callback, "CALLBACK_RETRY_DELAY_SECONDS", 0)
    bodies = []

    def handler(request: httpx.Request) -> httpx.Response:
        bodies.append(request.content)
        if len(bodies) <= failures:
            raise error("no connection", request=request)
        return httpx.Response(200, json={"status": "SUCCESS"})

    async with _client(handler) as client:
        assert await callback.send_callback(VALID_URL, {"a": 1}, client=client) == expected
    assert len(bodies) == 2 and bodies[0] == bodies[1]


@pytest.mark.asyncio
async def test_send_callback_stops_when_the_second_try_may_have_arrived(monkeypatch):
    monkeypatch.setattr(callback, "CALLBACK_RETRY_DELAY_SECONDS", 0)
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        error = httpx.ConnectError if calls == 1 else httpx.ReadTimeout
        raise error("fail", request=request)

    async with _client(handler) as client:
        assert await callback.send_callback(VALID_URL, {}, client=client) == "UNKNOWN"
    assert calls == 2


@pytest.mark.asyncio
async def test_send_callback_never_logs_url(caplog):
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout(f"timeout for {request.url}", request=request)

    with caplog.at_level("DEBUG"):
        async with _client(handler) as client:
            await callback.send_callback(VALID_URL, {}, client=client)
    assert "abc" not in caplog.text


# ===== 요청 스키마 =====


def _request(**overrides) -> dict:
    data = {
        "user_id": "123",
        "block_id": "12",
        "request_id": "550e8400-e29b-41d4-a716-446655440000",
        "utterance": "동아리에서 축제 부스 운영했어요",
        "callback_url": VALID_URL,
        "expires_at": "2026-09-30T12:00:50.000Z",
    }
    return {**data, **overrides}


def test_request_accepts_spec_example():
    parsed = KakaoTurnRequest.model_validate(_request())
    assert parsed.expires_at.tzinfo is not None


@pytest.mark.parametrize(
    "overrides",
    [
        {"utterance": ""},
        {"utterance": "   "},
        {"request_id": "not-a-uuid"},
        {"expires_at": "2026-09-30T12:00:50"},  # 시간대 없음
    ],
)
def test_request_rejects_invalid(overrides):
    with pytest.raises(ValueError):
        KakaoTurnRequest.model_validate(_request(**overrides))


def test_request_has_no_length_limit():
    text = "가" * 10_000
    assert KakaoTurnRequest.model_validate(_request(utterance=text)).utterance == text
