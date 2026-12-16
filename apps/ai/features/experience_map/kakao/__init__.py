"""프로그램 설명: 카카오 턴 상태 서비스 공개 인터페이스

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-245: 옛 엔진 제거 및 조회·테스트 기반 분리 |

카카오 기존 턴 상태 조회 (신규 실행은 엔진 재개발 중 차단)
"""

from features.experience_map.kakao.service import (
    KakaoTurnService,
    get_kakao_service,
    set_kakao_service,
)

__all__ = ["KakaoTurnService", "get_kakao_service", "set_kakao_service"]
