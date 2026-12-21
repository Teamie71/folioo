"""프로그램 설명: 한 번의 실행에서 읽지 못한 첨부 파일 모으기

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 실행 중 파일 준비 실패·성공 기록(화면의 파일 처리 실패 카드용) [FO-252] |

## 역할

- 서비스가 실행 하나를 `collect_file_failures()`로 감싸면, 그 안에서 파일 읽기 준비가
  실패한 첨부 ID가 모인다. 나중에 같은 실행에서 읽기에 성공하면 목록에서 뺀다.
- 실행 안에서 만든 작업에도 같은 목록이 전달된다(contextvar는 작업 생성 시 복사되며 목록 객체를 공유).
- 감싸지 않은 호출(Studio·테스트)에서는 아무것도 기록하지 않는다.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from uuid import UUID

_failures: ContextVar[set[UUID] | None] = ContextVar("experience_file_failures", default=None)


@contextmanager
def collect_file_failures() -> Iterator[set[UUID]]:
    """이 블록 안에서 읽지 못한 첨부 ID를 모은다."""
    failed: set[UUID] = set()
    token = _failures.set(failed)
    try:
        yield failed
    finally:
        _failures.reset(token)


def record_file_result(attachment_id: UUID, *, failed: bool) -> None:
    """파일 준비 결과를 기록한다. 성공하면 앞선 실패 기록을 지운다."""
    current = _failures.get()
    if current is None:
        return
    if failed:
        current.add(attachment_id)
    else:
        current.discard(attachment_id)


__all__ = ["collect_file_failures", "record_file_result"]
