"""프로그램 설명: 세션·대화·요청·파일 추출 기록을 DB에 저장하는 코드 모음

공통 DB 연결을 받아 저장소들을 묶는다. 연결을 만들고 닫는 일은 common/db와 앱 초기화가 맡는다.

작성자: 최진혁
최초 작성일: 2026.12.15
"""

import asyncpg

from features.experience_agent.storage.messages import MessageRepository
from features.experience_agent.storage.requests import RequestRepository
from features.experience_agent.storage.sessions import SessionRepository
from features.experience_agent.storage.turns import TurnRepository


class ExperienceRepository:
    """공통 DB 풀을 기록 저장소와 요청·대화 트랜잭션에 주입한다."""

    def __init__(self, pool: asyncpg.Pool, *, lease_seconds: int | None = None) -> None:
        self.sessions = SessionRepository(pool)
        self.messages = MessageRepository(pool)
        self.requests = RequestRepository(pool, lease_seconds=lease_seconds)
        self.turns = TurnRepository(pool, lease_seconds=lease_seconds)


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
