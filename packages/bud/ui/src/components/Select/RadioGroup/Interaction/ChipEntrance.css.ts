import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

/**
 * Chip 진입 모션(직무 찾기 전공 확정값). 모션 줄이기 설정이면 바로 보인다.
 * 1. 질문: 420ms ease-out으로 나타난다.
 * 2. 설명: 460ms 뒤 1150ms 동안 왼쪽에서 오른쪽으로 드러난다(cubic-bezier(0.22, 1, 0.36, 1)).
 * 3. 보기: 설명이 끝나고 30ms 뒤, 무작위 순서로 28ms씩 차이를 두고 260ms ease-out으로 나타난다.
 *
 * 보기 순서는 `useChipEntranceOrder`가 정하고 인라인 변수 `--bud-radio-entrance-stagger`로 넘긴다.
 * 나타나는 동안에는 opacity · visibility만 바꾸므로 눌림 모션(scale)과 겹치지 않는다.
 */
const motionOk = '(prefers-reduced-motion: no-preference)';
const hintDelay = 460;
const hintDuration = 1150;
export const staggerStep = 28;

/** 보기마다 넣는 지연(순서 × 28ms). 인라인 스타일로 넣으므로 이름을 고정한다. */
export const staggerProperty = '--bud-radio-entrance-stagger';

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const revealHint = keyframes({ from: { maskPosition: '100% 0' }, to: { maskPosition: '0 0' } });
const revealChoice = keyframes({
  from: { opacity: 0, visibility: 'hidden' },
  to: { opacity: 1, visibility: 'visible' },
});

export const title = style({
  '@layer': {
    [componentLayer]: {
      '@media': { [motionOk]: { animation: `${fadeIn} 420ms ease-out both` } },
    },
  },
});

export const hint = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        [motionOk]: {
          maskImage: 'linear-gradient(to right, #000 41%, transparent 59%)',
          maskSize: '250% 100%',
          maskRepeat: 'no-repeat',
          animation: `${revealHint} ${hintDuration}ms cubic-bezier(0.22, 1, 0.36, 1) ${hintDelay}ms both`,
        },
      },
    },
  },
});

export const choice = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        [motionOk]: {
          animationName: revealChoice,
          animationDuration: '260ms',
          animationTimingFunction: 'ease-out',
          animationFillMode: 'both',
          animationDelay: `calc(${hintDelay + hintDuration + 30}ms + var(${staggerProperty}, 0ms))`,
        },
      },
    },
  },
});
