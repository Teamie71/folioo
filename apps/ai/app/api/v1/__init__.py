"""프로그램 설명: API v1 패키지

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |
| 2026.12.15 | 최진혁 | FO-245: 고정 데모 API 라우터 등록 제거 |
"""

from fastapi import APIRouter

from features.experience_agent.config import get_settings

from .correction import router as correction_router

router = APIRouter(prefix="/v1")
router.include_router(correction_router)

# 경험맵 기능 flag가 꺼져 있으면 라우트 자체를 등록하지 않아 404가 된다.
experience_map_settings = get_settings()

if experience_map_settings.enabled:
    from .experience_map import router as experience_map_router

    router.include_router(experience_map_router)

__all__ = ["router"]
