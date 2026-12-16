"""프로그램 설명: 카카오 콜백·저장소 설정

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.16

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.16 | 최진혁 | FO-246 1-5: 카카오 조회·전달 기반을 신규 패키지로 이관 |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 호출처 없는 옛 실행기·복구 루프 설정 제거 |

카카오톡 턴 설정

경험정리 공용 설정(`features/experience_agent/config.py`)과 분리해 카톡 전용 값만 읽는다.

이관 출처: experience_map/kakao/config.py. 원본 작성자·최초 작성일은 미확인이다.
"""

import os
from urllib.parse import urlsplit

DEFAULT_CALLBACK_HOSTS = ("bot-api.kakao.com",)


CALLBACK_SEND_TIMEOUT_SECONDS = 4.0
"""콜백 한 번에 기다리는 최대 시간. 기한 안에 끝내야 하므로 짧게 둔다."""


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
