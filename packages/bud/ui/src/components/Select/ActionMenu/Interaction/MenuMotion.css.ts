import { keyframes, style } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../../interactions/Press/Press.css';
import { componentLayer } from '../../../../layers.css';

/**
 * 메뉴 열림 · 닫힘 모션. 트리거 쪽에서 쏘듯 나오며 커진다(SelectDropdown 패널과 같은 값).
 * - 트리거 아래로 열면 위에서 아래로, 위로 열면 아래에서 위로 나온다.
 * - 하위 메뉴(cascade)는 부모 행 쪽에서 옆으로 나온다. inline 목록 전환은 모션이 없다.
 * 기준점은 트리거(부모 행) 가운데다. 처음 값이라 화면에서 보고 아래 CSS 변수로 조정한다.
 * - `--bud-action-menu-enter-duration` 열 때 (기본 200ms)
 * - `--bud-action-menu-exit-duration` 닫을 때 (기본 120ms)
 * - `--bud-action-menu-offset` 트리거 쪽에서 출발하는 거리 (기본 8px)
 * - `--bud-action-menu-scale` 출발 크기 (기본 0.95)
 * 모션 줄이기 설정을 켠 사용자에게는 투명도만 바꾼다.
 */
const enterDuration = 'var(--bud-action-menu-enter-duration, 200ms)';
const exitDuration = 'var(--bud-action-menu-exit-duration, 120ms)';
const offset = 'var(--bud-action-menu-offset, 8px)';
const startScale = 'var(--bud-action-menu-scale, 0.95)';

/** 끝에서 부드럽게 멈춘다. Press · SelectDropdown과 같은 곡선. */
const easeOut = 'cubic-bezier(0.22, 1, 0.36, 1)';
const easeIn = 'cubic-bezier(0.4, 0, 1, 1)';

/** 닫힘 시간이 어떤 이유로 끝나지 않을 때 메뉴를 치우는 시간(ms). 닫힘 시간보다 길게. */
export const EXIT_FALLBACK = 300;

/** 출발 위치. 닫힐 때는 절반만 되돌아간다. */
const from = {
  bottom: `translateY(calc(-1 * ${offset}))`,
  top: `translateY(${offset})`,
  right: `translateX(calc(-1 * ${offset}))`,
  left: `translateX(${offset})`,
} as const;
const back = {
  bottom: `translateY(calc(-0.5 * ${offset}))`,
  top: `translateY(calc(0.5 * ${offset}))`,
  right: `translateX(calc(-0.5 * ${offset}))`,
  left: `translateX(calc(0.5 * ${offset}))`,
} as const;

type Side = keyof typeof from;
const sides = Object.keys(from) as Side[];

const enter = Object.fromEntries(
  sides.map((side) => [
    side,
    keyframes({
      from: { opacity: 0, transform: `${from[side]} scale(${startScale})` },
      to: { opacity: 1, transform: 'none' },
    }),
  ]),
) as Record<Side, string>;
const exit = Object.fromEntries(
  sides.map((side) => [
    side,
    keyframes({
      from: { opacity: 1, transform: 'none' },
      to: { opacity: 0, transform: `${back[side]} scale(${startScale})` },
    }),
  ]),
) as Record<Side, string>;
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } });

const directional = Object.fromEntries(
  sides.flatMap((side) => [
    [`&[data-state="open"][data-side="${side}"]`, { animationName: enter[side] }],
    [`&[data-state="closed"][data-side="${side}"]`, { animationName: exit[side] }],
  ]),
);

/** 제목 + 패널 전체가 함께 움직인다. 기준점(transform-origin)은 컴포넌트가 트리거 위치로 넣는다. */
export const surface = style({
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
        '(prefers-reduced-motion: no-preference)': { selectors: directional },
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

/**
 * 행: 배경색(Hover · 키보드 포커스 · 하위 메뉴 열림 color/bg/hover)은 Tabs와 같은 200ms ease-out으로 바뀐다.
 * 누르면 공통 눌림 모션(0.95)이 붙는다. 모션 줄이기 설정에서는 색만 바뀐다.
 * - `--bud-action-menu-hover-duration` 색이 바뀌는 시간 (기본 200ms)
 */
const hoverTransition = 'background-color var(--bud-action-menu-hover-duration, 200ms) ease-out';

export const item = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        transition: hoverTransition,
        '@media': {
          '(prefers-reduced-motion: no-preference)': {
            transition: `${hoverTransition}, ${pressTransition}`,
          },
        },
      },
    },
  },
]);
