import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

/**
 * 옵션 패널 열림 · 닫힘 모션. 트리거 쪽에서 쏘듯 나오며 커진다(토스 드롭다운 참고).
 * 처음 값이라 화면에서 보고 조정한다. 아래 CSS 변수로 한 곳에서 바꿀 수 있다.
 * - `--bud-dropdown-enter-duration` 열 때 (기본 200ms)
 * - `--bud-dropdown-exit-duration` 닫을 때 (기본 120ms)
 * - `--bud-dropdown-offset` 트리거 쪽에서 출발하는 거리 (기본 8px)
 * - `--bud-dropdown-scale` 출발 크기 (기본 0.95)
 *
 * 패널 위치(`data-side`)에 따라 기준점과 출발 방향이 바뀐다. 아래로 열리면 위 가운데에서 내려온다.
 * 모션 줄이기 설정을 켠 사용자에게는 투명도만 바꾼다.
 */
const enterDuration = 'var(--bud-dropdown-enter-duration, 200ms)';
const exitDuration = 'var(--bud-dropdown-exit-duration, 120ms)';
const offset = 'var(--bud-dropdown-offset, 8px)';
const startScale = 'var(--bud-dropdown-scale, 0.95)';

/** 끝에서 부드럽게 멈춘다. Press와 같은 곡선. */
export const easeOut = 'cubic-bezier(0.22, 1, 0.36, 1)';
const easeIn = 'cubic-bezier(0.4, 0, 1, 1)';

const enterDown = keyframes({
  from: { opacity: 0, transform: `translateY(calc(-1 * ${offset})) scale(${startScale})` },
  to: { opacity: 1, transform: 'none' },
});
const enterUp = keyframes({
  from: { opacity: 0, transform: `translateY(${offset}) scale(${startScale})` },
  to: { opacity: 1, transform: 'none' },
});
const exitDown = keyframes({
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: `translateY(calc(-0.5 * ${offset})) scale(${startScale})` },
});
const exitUp = keyframes({
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: `translateY(calc(0.5 * ${offset})) scale(${startScale})` },
});
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } });

export const panel = style({
  '@layer': {
    [componentLayer]: {
      animationFillMode: 'both',
      selectors: {
        '&[data-side="bottom"]': { transformOrigin: 'top center' },
        '&[data-side="top"]': { transformOrigin: 'bottom center' },
        '&[data-state="open"]': {
          animationDuration: enterDuration,
          animationTimingFunction: easeOut,
        },
        '&[data-state="closed"]': {
          animationDuration: exitDuration,
          animationTimingFunction: easeIn,
        },
      },
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          selectors: {
            '&[data-state="open"][data-side="bottom"]': { animationName: enterDown },
            '&[data-state="open"][data-side="top"]': { animationName: enterUp },
            '&[data-state="closed"][data-side="bottom"]': { animationName: exitDown },
            '&[data-state="closed"][data-side="top"]': { animationName: exitUp },
          },
        },
        '(prefers-reduced-motion: reduce)': {
          selectors: {
            '&[data-state="open"]': { animationName: fadeIn },
            '&[data-state="closed"]': { animationName: fadeOut },
          },
        },
      },
    },
  },
});

/** 화살표는 열리면 위를 향한다. 패널과 같은 시간 · 곡선. */
export const arrow = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          transition: `rotate ${enterDuration} ${easeOut}`,
        },
      },
    },
  },
});
