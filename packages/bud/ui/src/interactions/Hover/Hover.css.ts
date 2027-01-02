/**
 * 공통 hover 전환 시간. 컴포넌트의 transition 목록에서 바뀌는 속성 뒤에 붙인다.
 * 예: transition: `color ${hoverTiming}, ${pressTransition}`
 *
 * `:root`나 상위 요소에 `--bud-hover-duration`을 지정하면 그 아래 전체에 적용된다. (기본 150ms)
 */
export const hoverTiming = 'var(--bud-hover-duration, 150ms) ease-out';
