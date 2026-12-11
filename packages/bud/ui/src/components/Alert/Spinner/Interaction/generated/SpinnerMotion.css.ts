// 이 파일은 scripts/rive/gen-spinner.mjs가 Spinner.riv · 아트보드 Spinner에서 만든다. 직접 고치지 않는다.
// Rive에서 고친 뒤 .riv를 다시 내보내고 `pnpm --filter @bud-design/ui gen:spinner`를 실행한다.
import { createVar, keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../../layers.css';

// Spin: 84프레임 / 60fps = 1.4초 반복.
// Reduced: 120프레임 / 60fps = 2초 반복. 자세는 멈추고 투명도만 바뀐다.
// 기본은 Reduced의 멈춘 자세다. 모션 줄이기를 켜지 않았으면 Spin을, 켰으면 Reduced를 재생한다
// (상태 머신의 reducedMotion → Reduced 전환과 같다).
const arcGradientStartX = createVar({ syntax: '<number>', inherits: false, initialValue: '0' });
const arcGradientStartY = createVar({ syntax: '<number>', inherits: false, initialValue: '0' });
const arcGradientEndX = createVar({ syntax: '<number>', inherits: false, initialValue: '0' });
const arcGradientEndY = createVar({ syntax: '<number>', inherits: false, initialValue: '0' });

const arcTrimSpin = keyframes({
  '0%': {
    strokeDasharray: '0.734 200',
    strokeDashoffset: '-0.027',
    animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)',
  },
  '50%': {
    strokeDasharray: '73.484 200',
    strokeDashoffset: '-14.471',
    animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)',
  },
  '100%': { strokeDasharray: '0.735 200', strokeDashoffset: '-99.265' },
});

const arcGradientFrameSpin1 = keyframes({
  '0%': { vars: { [arcGradientStartX]: '-3.94' }, animationTimingFunction: 'linear' },
  '3.5714%': { vars: { [arcGradientStartX]: '-3.73' }, animationTimingFunction: 'linear' },
  '7.1429%': { vars: { [arcGradientStartX]: '-3.06' }, animationTimingFunction: 'linear' },
  '10.7143%': { vars: { [arcGradientStartX]: '-1.91' }, animationTimingFunction: 'linear' },
  '14.2857%': { vars: { [arcGradientStartX]: '-0.26' }, animationTimingFunction: 'linear' },
  '17.8571%': { vars: { [arcGradientStartX]: '1.83' }, animationTimingFunction: 'linear' },
  '21.4286%': { vars: { [arcGradientStartX]: '4.26' }, animationTimingFunction: 'linear' },
  '25%': { vars: { [arcGradientStartX]: '6.83' }, animationTimingFunction: 'linear' },
  '28.5714%': { vars: { [arcGradientStartX]: '9.33' }, animationTimingFunction: 'linear' },
  '32.1429%': { vars: { [arcGradientStartX]: '11.53' }, animationTimingFunction: 'linear' },
  '35.7143%': { vars: { [arcGradientStartX]: '13.32' }, animationTimingFunction: 'linear' },
  '39.2857%': { vars: { [arcGradientStartX]: '14.66' }, animationTimingFunction: 'linear' },
  '42.8571%': { vars: { [arcGradientStartX]: '15.56' }, animationTimingFunction: 'linear' },
  '46.4286%': { vars: { [arcGradientStartX]: '16.07' }, animationTimingFunction: 'linear' },
  '50%': { vars: { [arcGradientStartX]: '16.23' }, animationTimingFunction: 'linear' },
  '53.5714%': { vars: { [arcGradientStartX]: '17.14' }, animationTimingFunction: 'linear' },
  '57.1429%': { vars: { [arcGradientStartX]: '19.67' }, animationTimingFunction: 'linear' },
  '60.7143%': { vars: { [arcGradientStartX]: '22.73' }, animationTimingFunction: 'linear' },
  '64.2857%': { vars: { [arcGradientStartX]: '23.93' }, animationTimingFunction: 'linear' },
  '67.8571%': { vars: { [arcGradientStartX]: '19.96' }, animationTimingFunction: 'linear' },
  '71.4286%': { vars: { [arcGradientStartX]: '8.97' }, animationTimingFunction: 'linear' },
  '75%': { vars: { [arcGradientStartX]: '-6.28' }, animationTimingFunction: 'linear' },
  '78.5714%': { vars: { [arcGradientStartX]: '-18.99' }, animationTimingFunction: 'linear' },
  '82.1429%': { vars: { [arcGradientStartX]: '-23.96' }, animationTimingFunction: 'linear' },
  '85.7143%': { vars: { [arcGradientStartX]: '-21.57' }, animationTimingFunction: 'linear' },
  '89.2857%': { vars: { [arcGradientStartX]: '-15.72' }, animationTimingFunction: 'linear' },
  '92.8571%': { vars: { [arcGradientStartX]: '-10.02' }, animationTimingFunction: 'linear' },
  '96.4286%': { vars: { [arcGradientStartX]: '-6.31' }, animationTimingFunction: 'linear' },
  '100%': { vars: { [arcGradientStartX]: '-5.07' } },
});

const arcGradientFrameSpin2 = keyframes({
  '0%': { vars: { [arcGradientStartY]: '-23.67' }, animationTimingFunction: 'linear' },
  '3.5714%': { vars: { [arcGradientStartY]: '-23.71' }, animationTimingFunction: 'linear' },
  '7.1429%': { vars: { [arcGradientStartY]: '-23.8' }, animationTimingFunction: 'linear' },
  '10.7143%': { vars: { [arcGradientStartY]: '-23.92' }, animationTimingFunction: 'linear' },
  '14.2857%': { vars: { [arcGradientStartY]: '-24' }, animationTimingFunction: 'linear' },
  '17.8571%': { vars: { [arcGradientStartY]: '-23.93' }, animationTimingFunction: 'linear' },
  '21.4286%': { vars: { [arcGradientStartY]: '-23.62' }, animationTimingFunction: 'linear' },
  '25%': { vars: { [arcGradientStartY]: '-23.01' }, animationTimingFunction: 'linear' },
  '28.5714%': { vars: { [arcGradientStartY]: '-22.11' }, animationTimingFunction: 'linear' },
  '32.1429%': { vars: { [arcGradientStartY]: '-21.05' }, animationTimingFunction: 'linear' },
  '35.7143%': { vars: { [arcGradientStartY]: '-19.96' }, animationTimingFunction: 'linear' },
  '39.2857%': { vars: { [arcGradientStartY]: '-19' }, animationTimingFunction: 'linear' },
  '42.8571%': { vars: { [arcGradientStartY]: '-18.27' }, animationTimingFunction: 'linear' },
  '46.4286%': { vars: { [arcGradientStartY]: '-17.83' }, animationTimingFunction: 'linear' },
  '50%': { vars: { [arcGradientStartY]: '-17.68' }, animationTimingFunction: 'linear' },
  '53.5714%': { vars: { [arcGradientStartY]: '-16.8' }, animationTimingFunction: 'linear' },
  '57.1429%': { vars: { [arcGradientStartY]: '-13.75' }, animationTimingFunction: 'linear' },
  '60.7143%': { vars: { [arcGradientStartY]: '-7.71' }, animationTimingFunction: 'linear' },
  '64.2857%': { vars: { [arcGradientStartY]: '1.82' }, animationTimingFunction: 'linear' },
  '67.8571%': { vars: { [arcGradientStartY]: '13.33' }, animationTimingFunction: 'linear' },
  '71.4286%': { vars: { [arcGradientStartY]: '22.26' }, animationTimingFunction: 'linear' },
  '75%': { vars: { [arcGradientStartY]: '23.16' }, animationTimingFunction: 'linear' },
  '78.5714%': { vars: { [arcGradientStartY]: '14.68' }, animationTimingFunction: 'linear' },
  '82.1429%': { vars: { [arcGradientStartY]: '1.41' }, animationTimingFunction: 'linear' },
  '85.7143%': { vars: { [arcGradientStartY]: '-10.52' }, animationTimingFunction: 'linear' },
  '89.2857%': { vars: { [arcGradientStartY]: '-18.13' }, animationTimingFunction: 'linear' },
  '92.8571%': { vars: { [arcGradientStartY]: '-21.81' }, animationTimingFunction: 'linear' },
  '96.4286%': { vars: { [arcGradientStartY]: '-23.16' }, animationTimingFunction: 'linear' },
  '100%': { vars: { [arcGradientStartY]: '-23.46' } },
});

const arcGradientFrameSpin3 = keyframes({
  '0%': { vars: { [arcGradientEndX]: '5.11' }, animationTimingFunction: 'linear' },
  '3.5714%': { vars: { [arcGradientEndX]: '6.38' }, animationTimingFunction: 'linear' },
  '7.1429%': { vars: { [arcGradientEndX]: '10.19' }, animationTimingFunction: 'linear' },
  '10.7143%': { vars: { [arcGradientEndX]: '16.01' }, animationTimingFunction: 'linear' },
  '14.2857%': { vars: { [arcGradientEndX]: '21.85' }, animationTimingFunction: 'linear' },
  '17.8571%': { vars: { [arcGradientEndX]: '23.88' }, animationTimingFunction: 'linear' },
  '21.4286%': { vars: { [arcGradientEndX]: '18.09' }, animationTimingFunction: 'linear' },
  '25%': { vars: { [arcGradientEndX]: '4.48' }, animationTimingFunction: 'linear' },
  '28.5714%': { vars: { [arcGradientEndX]: '-11.04' }, animationTimingFunction: 'linear' },
  '32.1429%': { vars: { [arcGradientEndX]: '-21.33' }, animationTimingFunction: 'linear' },
  '35.7143%': { vars: { [arcGradientEndX]: '-23.97' }, animationTimingFunction: 'linear' },
  '39.2857%': { vars: { [arcGradientEndX]: '-21.45' }, animationTimingFunction: 'linear' },
  '42.8571%': { vars: { [arcGradientEndX]: '-17.45' }, animationTimingFunction: 'linear' },
  '46.4286%': { vars: { [arcGradientEndX]: '-14.42' }, animationTimingFunction: 'linear' },
  '50%': { vars: { [arcGradientEndX]: '-13.35' }, animationTimingFunction: 'linear' },
  '53.5714%': { vars: { [arcGradientEndX]: '-13.2' }, animationTimingFunction: 'linear' },
  '57.1429%': { vars: { [arcGradientEndX]: '-12.73' }, animationTimingFunction: 'linear' },
  '60.7143%': { vars: { [arcGradientEndX]: '-11.9' }, animationTimingFunction: 'linear' },
  '64.2857%': { vars: { [arcGradientEndX]: '-10.69' }, animationTimingFunction: 'linear' },
  '67.8571%': { vars: { [arcGradientEndX]: '-9.1' }, animationTimingFunction: 'linear' },
  '71.4286%': { vars: { [arcGradientEndX]: '-7.18' }, animationTimingFunction: 'linear' },
  '75%': { vars: { [arcGradientEndX]: '-5.04' }, animationTimingFunction: 'linear' },
  '78.5714%': { vars: { [arcGradientEndX]: '-2.87' }, animationTimingFunction: 'linear' },
  '82.1429%': { vars: { [arcGradientEndX]: '-0.83' }, animationTimingFunction: 'linear' },
  '85.7143%': { vars: { [arcGradientEndX]: '0.92' }, animationTimingFunction: 'linear' },
  '89.2857%': { vars: { [arcGradientEndX]: '2.29' }, animationTimingFunction: 'linear' },
  '92.8571%': { vars: { [arcGradientEndX]: '3.25' }, animationTimingFunction: 'linear' },
  '96.4286%': { vars: { [arcGradientEndX]: '3.8' }, animationTimingFunction: 'linear' },
  '100%': { vars: { [arcGradientEndX]: '3.98' } },
});

const arcGradientFrameSpin4 = keyframes({
  '0%': { vars: { [arcGradientEndY]: '-23.45' }, animationTimingFunction: 'linear' },
  '3.5714%': { vars: { [arcGradientEndY]: '-23.14' }, animationTimingFunction: 'linear' },
  '7.1429%': { vars: { [arcGradientEndY]: '-21.73' }, animationTimingFunction: 'linear' },
  '10.7143%': { vars: { [arcGradientEndY]: '-17.88' }, animationTimingFunction: 'linear' },
  '14.2857%': { vars: { [arcGradientEndY]: '-9.93' }, animationTimingFunction: 'linear' },
  '17.8571%': { vars: { [arcGradientEndY]: '2.41' }, animationTimingFunction: 'linear' },
  '21.4286%': { vars: { [arcGradientEndY]: '15.77' }, animationTimingFunction: 'linear' },
  '25%': { vars: { [arcGradientEndY]: '23.58' }, animationTimingFunction: 'linear' },
  '28.5714%': { vars: { [arcGradientEndY]: '21.31' }, animationTimingFunction: 'linear' },
  '32.1429%': { vars: { [arcGradientEndY]: '11' }, animationTimingFunction: 'linear' },
  '35.7143%': { vars: { [arcGradientEndY]: '-1.22' }, animationTimingFunction: 'linear' },
  '39.2857%': { vars: { [arcGradientEndY]: '-10.76' }, animationTimingFunction: 'linear' },
  '42.8571%': { vars: { [arcGradientEndY]: '-16.47' }, animationTimingFunction: 'linear' },
  '46.4286%': { vars: { [arcGradientEndY]: '-19.18' }, animationTimingFunction: 'linear' },
  '50%': { vars: { [arcGradientEndY]: '-19.94' }, animationTimingFunction: 'linear' },
  '53.5714%': { vars: { [arcGradientEndY]: '-20.04' }, animationTimingFunction: 'linear' },
  '57.1429%': { vars: { [arcGradientEndY]: '-20.34' }, animationTimingFunction: 'linear' },
  '60.7143%': { vars: { [arcGradientEndY]: '-20.84' }, animationTimingFunction: 'linear' },
  '64.2857%': { vars: { [arcGradientEndY]: '-21.49' }, animationTimingFunction: 'linear' },
  '67.8571%': { vars: { [arcGradientEndY]: '-22.21' }, animationTimingFunction: 'linear' },
  '71.4286%': { vars: { [arcGradientEndY]: '-22.9' }, animationTimingFunction: 'linear' },
  '75%': { vars: { [arcGradientEndY]: '-23.46' }, animationTimingFunction: 'linear' },
  '78.5714%': { vars: { [arcGradientEndY]: '-23.83' }, animationTimingFunction: 'linear' },
  '82.1429%': { vars: { [arcGradientEndY]: '-23.99' }, animationTimingFunction: 'linear' },
  '85.7143%': { vars: { [arcGradientEndY]: '-23.98' }, animationTimingFunction: 'linear' },
  '89.2857%': { vars: { [arcGradientEndY]: '-23.89' }, animationTimingFunction: 'linear' },
  '92.8571%': { vars: { [arcGradientEndY]: '-23.78' }, animationTimingFunction: 'linear' },
  '96.4286%': { vars: { [arcGradientEndY]: '-23.7' }, animationTimingFunction: 'linear' },
  '100%': { vars: { [arcGradientEndY]: '-23.67' } },
});

const rotorMotionSpin = keyframes({
  '0%': { transform: 'rotate(0deg)', animationTimingFunction: 'linear' },
  '100%': { transform: 'rotate(362.74099deg)' },
});

const rotorMotionReduced = keyframes({
  '0%': { opacity: 1, animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)' },
  '50%': { opacity: 0.4, animationTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)' },
  '100%': { opacity: 1 },
});

export const arcTrim = style({
  '@layer': {
    [componentLayer]: {
      strokeDasharray: '73.484 200',
      strokeDashoffset: '-14.471',
      '@media': {
        '(prefers-reduced-motion: no-preference)': { animation: `${arcTrimSpin} 1.4s infinite` },
      },
    },
  },
});

export const arcGradientFrame = style({
  '@layer': {
    [componentLayer]: {
      vars: {
        [arcGradientStartX]: '16.23',
        [arcGradientStartY]: '-17.68',
        [arcGradientEndX]: '-13.35',
        [arcGradientEndY]: '-19.94',
      },
      transform: `matrix(calc(${arcGradientEndX} - ${arcGradientStartX}), calc(${arcGradientEndY} - ${arcGradientStartY}), calc(${arcGradientStartY} - ${arcGradientEndY}), calc(${arcGradientEndX} - ${arcGradientStartX}), ${arcGradientStartX}, ${arcGradientStartY})`,
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${arcGradientFrameSpin1} 1.4s infinite, ${arcGradientFrameSpin2} 1.4s infinite, ${arcGradientFrameSpin3} 1.4s infinite, ${arcGradientFrameSpin4} 1.4s infinite`,
        },
      },
    },
  },
});

export const rotorMotion = style({
  '@layer': {
    [componentLayer]: {
      transform: 'rotate(181.3705deg)',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${rotorMotionSpin} 1.4s infinite`,
        },
        '(prefers-reduced-motion: reduce)': { animation: `${rotorMotionReduced} 2s infinite` },
      },
    },
  },
});
