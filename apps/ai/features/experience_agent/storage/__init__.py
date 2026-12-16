"""프로그램 설명: AI 기록 저장소 패키지

작성자: 최진혁
최초 작성일: 2026.12.15
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 신규 경험정리 에이전트 폴더 구조 준비 |
| 2026.12.15 | 최진혁 | FO-246: 세션·대화 조회·요청 저장소 기반 선별 이관 |

## 역할

기존 공통 DB 풀을 세션·대화·요청 저장소에 주입해 서버와 연결한다.

## 구현 상태

저장소별 책임만 조립한다. DB 연결 생성·종료는 common/db와 앱 초기화가 담당한다.

이관 출처: experience_map/repository.py. 원본 작성자·최초 작성일은 미확인이다.
원본 FO-245 정리 및 FO-246 인증 참조 전환 이력을 유지한 기반이다.
"""

import asyncpg

from features.experience_agent.storage.messages import MessageRepository
from features.experience_agent.storage.requests import RequestRepository
from features.experience_agent.storage.sessions import SessionRepository


class ExperienceRepository:
    """같은 공통 DB 풀을 사용하는 세 저장소의 연결점."""

    def __init__(self, pool: asyncpg.Pool, *, lease_seconds: int | None = None) -> None:
        self.sessions = SessionRepository(pool)
        self.messages = MessageRepository(pool)
        self.requests = RequestRepository(pool, lease_seconds=lease_seconds)


_repository: ExperienceRepository | None = None


def get_repository() -> ExperienceRepository:
    """앱에서 초기화한 저장소를 반환한다."""
    if _repository is None:
        raise RuntimeError(
            "경험정리 저장소가 초기화되지 않았습니다. init_repository()를 호출하세요."
        )
    return _repository


def init_repository(pool: asyncpg.Pool) -> ExperienceRepository:
    """새 연결을 만들지 않고 공통 DB 풀을 주입한다."""
    global _repository
    _repository = ExperienceRepository(pool)
    return _repository


def set_repository(repository: ExperienceRepository | None) -> None:
    """테스트 주입과 앱 종료 시 저장소를 초기화한다."""
    global _repository
    _repository = repository
