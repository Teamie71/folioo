"""프로그램 설명: 카카오에 최종 답변을 보내는 콜백

콜백 URL은 한 번만 쓸 수 있는 비밀 값이다. 로그·예외 메시지에 URL을 싣지 않는다.

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 45초 안내와 경험 선택 답장 추가 [FO-258] |
| 2026.12.29 | 최진혁 | 답변에 활동 바꾸기 버튼, 번호 목록에 전체 선택·작업 취소 버튼 추가 [FO-281] |
| 2026.12.30 | 최진혁 | 카카오에 연결하지 못했으면 한 번 더 전송, 삭제된 활동 안내와 다시 선택 버튼 추가 [FO-281] |
"""

import asyncio
import logging
from typing import Any
from urllib.parse import urlsplit

import httpx

from features.experience_agent.agent.prompts import KAKAO_CHANGE_ACTIVITY_LABEL
from features.experience_agent.channels.kakao.config import (
    CALLBACK_RETRY_DELAY_SECONDS,
    CALLBACK_SEND_TIMEOUT_SECONDS,
    get_allowed_callback_hosts,
)
from features.experience_agent.channels.kakao.schemas import DeliveryStatus

logger = logging.getLogger(__name__)

MAX_SUMMARY_CHARS = 1000

FAILURE_TEXT = "앗, 작업 중 오류가 발생했어요.\n웹에서 다시 시도해주세요."
SUCCESS_BUTTON_DESCRIPTION = "Folioo 웹에서 정리한 경험을 확인할 수 있어요."
SUCCESS_BUTTON_LABEL = "웹에서 확인하기"
FAILURE_BUTTON_LABEL = "웹에서 다시 시도하기"
SELECT_ALL = "전체 선택"
CANCEL = "작업 취소"
"""번호 목록의 버튼 이름. 누르면 같은 글자가 사용자의 답으로 온다."""
ACTIVITY_GONE_TEXT = "선택한 활동을 사용할 수 없어요.\n활동을 다시 선택해 주세요."
RESELECT_LABEL = "활동 다시 선택"
INTERIM_TEXT = "아직 정리 중이에요.\n잠시 후 웹에서 확인해 주세요."
UNKNOWN_TEXT = "처리 결과를 확인하고 있어요.\n잠시 후 웹에서 확인해 주세요."
CHANGE_ACTIVITY_COMMAND = "/활동변경"
"""메인 서버가 활동 목록으로 답하는 말. 버튼을 누르면 사용자 대신 보낸다."""
EMPTY_SUMMARY = "경험 정리를 마쳤어요."


def validate_callback_url(url: str) -> None:
    """실제 카카오 HTTPS 콜백 대상만 허용한다.

    Raises:
        ValueError: https 가 아니거나 허용 호스트가 아니거나 자격증명·포트가 섞인 경우.
            메시지에 URL 을 싣지 않는다.
    """
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        port = parts.port
    except ValueError as exc:
        raise ValueError("callback_url 형식이 올바르지 않습니다.") from exc

    if parts.scheme != "https":
        raise ValueError("callback_url 은 https 여야 합니다.")
    if parts.username or parts.password or port not in (None, 443):
        raise ValueError("callback_url 에 허용되지 않는 구성이 있습니다.")
    if host not in get_allowed_callback_hosts():
        raise ValueError("callback_url 호스트가 허용 목록에 없습니다.")


def build_summary(*texts: str | None) -> str:
    """AI 답변들을 카톡 simpleText 한도(1000자)에 맞춰 합친다."""
    joined = "\n\n".join(t.strip() for t in texts if t and t.strip())
    if not joined:
        return EMPTY_SUMMARY
    if len(joined) <= MAX_SUMMARY_CHARS:
        return joined
    return joined[: MAX_SUMMARY_CHARS - 1].rstrip() + "…"


def build_success_payload(summary: str, web_url: str) -> dict[str, Any]:
    """요약 simpleText 와 웹·활동 바꾸기 버튼 textCard 로 구성한다 (outputs 2개)."""
    return {
        "version": "2.0",
        "template": {
            "outputs": [
                {"simpleText": {"text": summary[:MAX_SUMMARY_CHARS]}},
                {
                    "textCard": {
                        "description": SUCCESS_BUTTON_DESCRIPTION,
                        "buttons": [
                            {
                                "action": "webLink",
                                "label": SUCCESS_BUTTON_LABEL,
                                "webLinkUrl": web_url,
                            },
                            {
                                "action": "message",
                                "label": KAKAO_CHANGE_ACTIVITY_LABEL,
                                "messageText": CHANGE_ACTIVITY_COMMAND,
                            },
                        ],
                    }
                },
            ]
        },
    }


def _card_payload(text: str, label: str, web_url: str) -> dict[str, Any]:
    """안내 문구와 웹 버튼 하나로 된 카드."""
    return {
        "version": "2.0",
        "template": {
            "outputs": [
                {
                    "textCard": {
                        "description": text,
                        "buttons": [
                            {
                                "action": "webLink",
                                "label": label,
                                "webLinkUrl": web_url,
                            }
                        ],
                    }
                }
            ]
        },
    }


def build_failure_payload(web_url: str, text: str = FAILURE_TEXT) -> dict[str, Any]:
    """확정 실패 문구. 되돌리기 버튼은 넣지 않는다."""
    return _card_payload(text, FAILURE_BUTTON_LABEL, web_url)


def build_guide_payload(web_url: str, text: str) -> dict[str, Any]:
    """처리하지 않은 이유나 진행 상황을 알리는 안내."""
    return _card_payload(text, SUCCESS_BUTTON_LABEL, web_url)


def build_activity_gone_payload() -> dict[str, Any]:
    """활동이 삭제돼 정리할 수 없을 때의 안내와 활동을 다시 고르는 버튼."""
    button = {"action": "message", "label": RESELECT_LABEL, "messageText": CHANGE_ACTIVITY_COMMAND}
    card = {"description": ACTIVITY_GONE_TEXT, "buttons": [button]}
    return {"version": "2.0", "template": {"outputs": [{"textCard": card}]}}


def build_text_payload(text: str) -> dict[str, Any]:
    """버튼 없는 안내."""
    return {"version": "2.0", "template": {"outputs": [{"simpleText": {"text": text}}]}}


def build_selection_payload(text: str, guide: str) -> dict[str, Any]:
    """번호 목록과, 여러 개 고르는 방법 아래의 전체 선택·작업 취소 버튼."""
    payload = build_text_payload(text[:MAX_SUMMARY_CHARS])
    buttons = [
        {"action": "message", "label": label, "messageText": label}
        for label in (SELECT_ALL, CANCEL)
    ]
    payload["template"]["outputs"].append({"textCard": {"description": guide, "buttons": buttons}})
    return payload


async def send_callback(
    url: str,
    payload: dict[str, Any],
    *,
    client: httpx.AsyncClient | None = None,
    timeout: float = CALLBACK_SEND_TIMEOUT_SECONDS,
) -> DeliveryStatus:
    """콜백을 전송하고 전달 상태를 판정한다. 연결하지 못했을 때만 한 번 더 보낸다.

    - HTTP 2xx 이고 본문 `status` 가 SUCCESS: SUCCESS
    - 본문 `status` 가 FAIL/ERROR, 또는 4xx, 또는 두 번 모두 연결 실패: FAIL
    - 타임아웃·5xx·본문을 읽을 수 없음 등 도달 여부를 알 수 없는 경우: UNKNOWN

    HTTP 200 만으로 성공이라고 판정하지 않는다. 연결한 뒤에는 재전송하지 않는다 — URL 은
    한 번만 쓸 수 있고, UNKNOWN 은 이미 전달됐을 수 있다.
    """
    owns_client = client is None
    http = client or httpx.AsyncClient(follow_redirects=False)
    try:
        try:
            response = await http.post(url, json=payload, timeout=timeout)
        except (httpx.ConnectError, httpx.ConnectTimeout):
            # 카카오에 닿기 전이라 답장 주소를 쓰지 않았다.
            logger.warning("카카오 콜백에 연결하지 못해 한 번 더 보냅니다")
            await asyncio.sleep(CALLBACK_RETRY_DELAY_SECONDS)
            response = await http.post(url, json=payload, timeout=timeout)
    except (httpx.ConnectError, httpx.ConnectTimeout):
        logger.warning("카카오 콜백 연결 실패")
        return "FAIL"
    except Exception as exc:
        # URL 이 메시지에 섞일 수 있어 예외 클래스만 남긴다.
        logger.warning("카카오 콜백 전달 결과 불명 (%s)", type(exc).__name__)
        return "UNKNOWN"
    finally:
        if owns_client:
            await http.aclose()

    if response.is_redirect or 300 <= response.status_code < 400:
        logger.warning("카카오 콜백이 리다이렉트를 응답했습니다 (HTTP %s)", response.status_code)
        return "FAIL"
    if 400 <= response.status_code < 500:
        logger.warning("카카오 콜백이 거절됐습니다 (HTTP %s)", response.status_code)
        return "FAIL"
    if response.status_code >= 500:
        logger.warning("카카오 콜백 서버 오류 (HTTP %s)", response.status_code)
        return "UNKNOWN"

    try:
        body = response.json()
    except Exception:
        return "UNKNOWN"
    body_status = str(body.get("status", "")).upper() if isinstance(body, dict) else ""
    if body_status == "SUCCESS":
        return "SUCCESS"
    if body_status in {"FAIL", "ERROR"}:
        logger.warning("카카오 콜백 본문 status=%s", body_status)
        return "FAIL"
    return "UNKNOWN"
