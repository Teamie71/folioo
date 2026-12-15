import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

const easeOut = 'cubic-bezier(0.22, 1, 0.36, 1)';

const indeterminateSlide = keyframes({
  '0%': { transform: 'translateX(-100%)' },
  '50%': { transform: 'translateX(120%)' },
  '100%': { transform: 'translateX(260%)' },
});

/** 미확정 대기(Indeterminate) 막대 이동 모션. 완료 전 100%로 멈추지 않는다. */
export const indeterminate = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${indeterminateSlide} 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite`,
        },
        // 모션 줄이기 설정에서는 움직이지 않되 대기 상태임을 알 수 있게 가운데에 표시를 유지한다.
        '(prefers-reduced-motion: reduce)': {
          transform: 'translateX(75%)',
        },
      },
    },
  },
});

/** 단계/연속 진행률 채움 전환 (scaleX) */
export const fillTransition = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          transition: `transform 420ms ${easeOut}`,
        },
      },
    },
  },
});

/** 문항 단위 미니 세그먼트 채움 전환 (scaleX) */
export const segmentTransition = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          transition: `transform 300ms ${easeOut}`,
        },
      },
    },
  },
});
