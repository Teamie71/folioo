"""프로그램 설명: 경험정리 rate limit 테스트

작성자: 미확인
최초 작성일: 미확인
최근 수정일: 2026.12.15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.15 | 최진혁 | FO-246: 인증·설정·오류 참조를 신규 에이전트 경로로 전환 |

"""

from features.experience_agent.auth import SlidingWindowRateLimiter


def test_allows_requests_within_limit():
    limiter = SlidingWindowRateLimiter(max_requests=3, window_seconds=60)

    assert [limiter.check("123", now=0.0) for _ in range(3)] == [None, None, None]


def test_blocks_over_limit():
    limiter = SlidingWindowRateLimiter(max_requests=3, window_seconds=60)
    for _ in range(3):
        limiter.check("123", now=0.0)

    retry_after = limiter.check("123", now=0.0)

    assert retry_after is not None
    assert retry_after > 0


def test_limits_are_per_user():
    """티켓 sub 단위로 센다. 한 사용자의 폭주가 다른 사용자를 막지 않는다."""
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("123", now=0.0)
    limiter.check("123", now=0.0)

    assert limiter.check("123", now=0.0) is not None
    assert limiter.check("456", now=0.0) is None


def test_window_slides():
    """창이 지나면 다시 허용한다."""
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("123", now=0.0)
    limiter.check("123", now=10.0)

    assert limiter.check("123", now=20.0) is not None
    # 첫 요청(0초)이 창을 벗어난다.
    assert limiter.check("123", now=61.0) is None


def test_retry_after_counts_until_oldest_hit_expires():
    limiter = SlidingWindowRateLimiter(max_requests=1, window_seconds=60)
    limiter.check("123", now=0.0)

    retry_after = limiter.check("123", now=30.0)

    # 30초 남았고 올림해서 최소 30 이상이다.
    assert retry_after is not None
    assert 30 <= retry_after <= 31


def test_reset_clears_user():
    limiter = SlidingWindowRateLimiter(max_requests=1, window_seconds=60)
    limiter.check("123", now=0.0)

    limiter.reset("123")

    assert limiter.check("123", now=0.0) is None


def test_reset_all():
    limiter = SlidingWindowRateLimiter(max_requests=1, window_seconds=60)
    limiter.check("123", now=0.0)
    limiter.check("456", now=0.0)

    limiter.reset()

    assert limiter.check("123", now=0.0) is None
    assert limiter.check("456", now=0.0) is None
