/** 약 6.6%의 절제된 오버슈트를 가진 감쇠 스프링 커브 (CSS linear()) */
const iconSpringCurve =
  'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017 19.6%, 1.055 22.8%, 1.066 26.2%, 1.054 31.1%, 1.016 40.9%, 0.998 51.3%, 0.996 60.2%, 1 100%)';

/** hover 해제 시 튀지 않고 제자리로 깔끔하게 안착하는 전환 */
export const iconHoverRestTransition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';

/** hover 진입 시 스프링 탄성으로 미세하게 걸리는 상태 */
export const iconHoverLiftStyle = {
  transform: 'translateY(-1px) scale(1.07)',
  transition: `transform 260ms ${iconSpringCurve}`,
} as const;

/** 호버 지원 포인터 장치이면서 모션 줄이기 설정이 꺼진 환경에서만 적용한다. */
export const iconHoverMedia = '(hover: hover) and (prefers-reduced-motion: no-preference)';

/** 우측 방향 화살표(chevron)의 미세 이동 전환 */
export const chevronNudgeTransition = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)';
