// 이 파일은 scripts/rive/gen-spinner.mjs가 SpinnerButton.riv · 아트보드 SpinnerButton에서 만든다. 직접 고치지 않는다.
// Rive에서 고친 뒤 .riv를 다시 내보내고 `pnpm --filter @bud-design/ui gen:spinner`를 실행한다.
import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../../layers.css';

// Spin: 84프레임 / 60fps = 1.4초 반복.
// Reduced: 120프레임 / 60fps = 2초 반복. 자세는 멈추고 투명도만 바뀐다.
// 기본은 Reduced의 멈춘 자세다. 모션 줄이기를 켜지 않았으면 Spin을, 켰으면 Reduced를 재생한다
// (상태 머신의 reducedMotion → Reduced 전환과 같다).

const arcTrimSpin = keyframes({
  '0%': {
    strokeDasharray: '0.7497 200',
    strokeDashoffset: '-0.0191',
    animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)',
  },
  '50%': {
    strokeDasharray: '74.9699 200',
    strokeDashoffset: '-13.7283',
    animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)',
  },
  '100%': { strokeDasharray: '0.7497 200', strokeDashoffset: '-99.2503' },
});

const rotorMotionSpin = keyframes({
  '0%': { transform: 'rotate(0deg)', animationTimingFunction: 'linear' },
  '100%': { transform: 'rotate(362.76771deg)' },
});

const rotorMotionReduced = keyframes({
  '0%': { opacity: 1, animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)' },
  '50%': { opacity: 0.4, animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)' },
  '100%': { opacity: 1 },
});

export const arcTrim = style({
  '@layer': {
    [componentLayer]: {
      strokeDasharray: '74.9699 200',
      strokeDashoffset: '-13.7283',
      '@media': {
        '(prefers-reduced-motion: no-preference)': { animation: `${arcTrimSpin} 1.4s infinite` },
      },
    },
  },
});

export const rotorMotion = style({
  '@layer': {
    [componentLayer]: {
      transform: 'rotate(181.3839deg)',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${rotorMotionSpin} 1.4s infinite`,
        },
        '(prefers-reduced-motion: reduce)': { animation: `${rotorMotionReduced} 2s infinite` },
      },
    },
  },
});
