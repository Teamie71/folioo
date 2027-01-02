const DISMISSED_COOKIE = 'feedback-request-dismissed=1';

/** 닫은 상태를 만료일 없는 쿠키로 남긴다. 새 탭에서도 유지되고, 브라우저를 끄면 사라진다. */
export function dismissFeedbackRequest() {
  document.cookie = `${DISMISSED_COOKIE}; path=/; SameSite=Lax`;
  document.documentElement.dataset.feedbackRequest = 'dismissed';
}

/**
 * 닫은 사용자에게 피드백 요청이 잠깐 보였다가 사라지지 않게 한다.
 * 화면이 그려지기 전에 실행하도록 루트 레이아웃의 head에 그대로 넣는다.
 */
export const FEEDBACK_REQUEST_SCRIPT = `(function () {
  if (document.cookie.split('; ').indexOf('${DISMISSED_COOKIE}') === -1) return;
  document.documentElement.dataset.feedbackRequest = 'dismissed';
})();`;
