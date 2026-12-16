import { vars } from '@bud-design/tokens';
import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

/**
 * 토스트 진입 · 퇴장 모션.
 * - 나타날 때: 아래에서 위로 올라오며 페이드인
 * - 사라질 때: 오른쪽으로 밀려나며 페이드아웃
 * 아래 CSS 변수로 한 곳에서 조정할 수 있다.
 * - `--bud-toast-enter-duration` 나타날 때 (기본 200ms)
 * - `--bud-toast-exit-duration` 사라질 때 (기본 180ms)
 * - `--bud-toast-enter-offset` 아래에서 출발하는 거리 (기본 spacing-sm · 12px)
 * - `--bud-toast-exit-offset` 오른쪽으로 나가는 거리 (기본 spacing-lg · 20px)
 * 모션 줄이기 설정을 켠 사용자에게는 투명도만 바꾼다.
 */
const enterDuration = 'var(--bud-toast-enter-duration, 200ms)';
const exitDuration = 'var(--bud-toast-exit-duration, 180ms)';
const enterOffset = `var(--bud-toast-enter-offset, ${vars.spacing.sm})`;
const exitOffset = `var(--bud-toast-exit-offset, ${vars.spacing.lg})`;

/** 끝에서 부드럽게 멈춘다. Press · SelectDropdown · ActionMenu와 같은 곡선. */
const easeOut = 'cubic-bezier(0.22, 1, 0.36, 1)';
const easeIn = 'cubic-bezier(0.4, 0, 1, 1)';

/** 닫힘 모션이 어떤 이유로 끝나지 않을 때 토스트를 치우는 시간(ms). 닫힘 시간보다 길게. */
export const EXIT_FALLBACK = 300;

const enterUp = keyframes({
  from: { opacity: 0, transform: `translateY(${enterOffset})` },
  to: { opacity: 1, transform: 'none' },
});

const exitRight = keyframes({
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: `translateX(${exitOffset})` },
});

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } });

export const toast = style({
  '@layer': {
    [componentLayer]: {
      animationFillMode: 'both',
      selectors: {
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
            '&[data-state="open"]': { animationName: enterUp },
            '&[data-state="closed"]': { animationName: exitRight },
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
