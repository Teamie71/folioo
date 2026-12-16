"""프로그램 설명: 역할별 저장소 테스트의 공통 연결 fixture

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 저장소 테스트 분리 및 새 정책에 필요한 보호 검증 |
| 2026.12.15 | 최진혁 | FO-245: 옛 화면 설정의 DB 조회 회귀 검증 및 30일 삭제 전용 테스트 정리 |
"""

import pytest

from features.experience_agent.storage import ExperienceRepository


@pytest.fixture
def repo(clean_db):
    """운영 DB와 분리된 공통 풀을 세 저장소에 주입한다."""
    return ExperienceRepository(clean_db, lease_seconds=300)
