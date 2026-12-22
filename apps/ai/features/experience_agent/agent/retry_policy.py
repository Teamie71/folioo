"""프로그램 설명: 실패한 요청의 재시도 허용 규칙

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 재시도 가능한 실패 원인과 재시도 기간(24시간) [FO-252] |

## 역할

- 화면설계서 10-3: AI 처리 실패·시간 초과·서버 오류로 끝난 요청에 "다시 시도하기"를 보여준다.
- 같은 입력으로 다시 해도 결과가 같은 실패(중지·선택 닫힘·활동 삭제·입력 과다 등)는 재시도하지 않는다.
- 재시도는 실패 후 24시간 안, 그 세션의 마지막 요청에만 허용한다(되돌리기 기한과 같음).
"""

from datetime import timedelta

RETRY_WINDOW = timedelta(hours=24)

# 모델·도구·외부 호출의 일시 오류이거나 맵이 그사이 바뀐 경우. 다시 실행하면 달라질 수 있다.
RETRYABLE_CODES = frozenset(
    {
        "agent_execution_failed",
        "execution_timeout",
        "execution_interrupted",
        "ownership_lost",
        "model_failed",
        "empty_model_response",
        "invalid_model_response",
        "incomplete_response",
        "tool_execution_failed",
        "invalid_draft",
        "draft_version_conflict",
        "activity_version_conflict",
        "commit_conflict",
        "commit_not_applied",
        "commit_check_failed",
    }
)


def is_retryable(code: str | None) -> bool:
    """실패 원인 코드로 재시도 버튼을 보여줄지 정한다."""
    return code in RETRYABLE_CODES


__all__ = ["RETRY_WINDOW", "RETRYABLE_CODES", "is_retryable"]
