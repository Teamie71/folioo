"""프로그램 설명: 카카오 전용 설정

경험정리 공용 설정(`features/experience_agent/config.py`)과 분리해 카카오에만 필요한 값을 읽는다.

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 안내·중지·이어받기 시간 추가 [FO-258] |
| 2026.12.30 | 최진혁 | 카카오 연결 실패 뒤 다시 보내기까지의 시간 추가 [FO-281] |
"""

import os
from urllib.parse import urlsplit

DEFAULT_CALLBACK_HOSTS = ("bot-api.kakao.com",)


CALLBACK_SEND_TIMEOUT_SECONDS = 4.0
"""콜백 한 번에 기다리는 최대 시간. 기한 안에 끝내야 하므로 짧게 둔다."""

CALLBACK_RETRY_DELAY_SECONDS = 0.5
"""카카오에 연결하지 못했을 때 다시 보내기까지 기다리는 시간."""


INTERIM_MARGIN_SECONDS = 5.0
"""카카오 답장 기한(expires_at)보다 이만큼 먼저, 곧 접수 45초 뒤에 "아직 정리 중" 안내를 보낸다."""

STOP_AFTER_EXPIRY_SECONDS = 200.0
"""답장 기한 뒤 정리를 더 이어 가는 시간. 접수 250초 뒤에 중지를 요청한다."""

STOP_GRACE_SECONDS = 35.0
"""중지를 기다리는 시간. 메인 서버의 대화 잠금(5분)이 풀리기 전에 끝나야 한다."""

RECOVERY_INTERVAL_SECONDS = 15.0
"""끝내지 못한 요청을 찾아 이어받는 간격."""


def get_web_experience_url() -> str:
    """웹 버튼이 가리킬 경험 맵 주소 (`KAKAO_WEB_EXPERIENCE_URL`)

    Raises:
        ValueError: 환경변수가 없거나 https 주소가 아닌 경우
    """
    url = os.getenv("KAKAO_WEB_EXPERIENCE_URL", "").strip()
    if not url:
        raise ValueError("KAKAO_WEB_EXPERIENCE_URL 환경변수가 설정되지 않았습니다.")
    if urlsplit(url).scheme != "https":
        raise ValueError("KAKAO_WEB_EXPERIENCE_URL 은 https 주소여야 합니다.")
    return url


def get_allowed_callback_hosts() -> tuple[str, ...]:
    """콜백을 허용할 호스트 (`KAKAO_CALLBACK_ALLOWED_HOSTS`, 쉼표 구분)"""
    raw = os.getenv("KAKAO_CALLBACK_ALLOWED_HOSTS", "")
    hosts = tuple(h.strip().lower() for h in raw.split(",") if h.strip())
    return hosts or DEFAULT_CALLBACK_HOSTS
