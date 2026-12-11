import { createVar, style } from '@vanilla-extract/css';
import { componentLayer } from '../../layers.css';

/**
 * 버튼류 공통 눌림 모션.
 * 정책: 누를 수 있는 버튼은 배경·테두리 유무와 관계없이 모두 적용한다(Ghost, TextButton 포함).
 *
 * 값은 아래 CSS 변수로 한 곳에서 바꿀 수 있다. 버튼에는 기본값을 심지 않으므로
 * `:root`나 상위 요소에 지정하면 그 아래 버튼 전체에 적용된다.
 * - `--bud-press-scale` 눌렸을 때 크기 (기본 0.95)
 * - `--bud-press-in-duration` 눌러 들어갈 때 (기본 60ms)
 * - `--bud-press-out-duration` 손을 뗄 때 (기본 180ms)
 */
const pressScale = 'var(--bud-press-scale, 0.95)';
const pressInDuration = 'var(--bud-press-in-duration, 60ms)';
const pressOutDuration = 'var(--bud-press-out-duration, 180ms)';

/** 터치 입력은 `pressEvents`가 이 속성을 붙였다 뗀다. */
export const pressedAttribute = 'data-bud-pressed';

const pressDuration = createVar();

/** 컴포넌트의 transition 목록에 덧붙인다. 들어갈 때 빠르게, 돌아올 때 끝에서 부드럽게 멈춘다. */
export const pressTransition = `scale ${pressDuration} cubic-bezier(0.22, 1, 0.36, 1)`;

const enabled = '&:not(:disabled):not([aria-disabled="true"]):not([aria-busy="true"])';
const pressedStyle = { scale: pressScale, vars: { [pressDuration]: pressInDuration } };

export const pressable = style({
  '@layer': {
    [componentLayer]: {
      vars: { [pressDuration]: pressOutDuration },
      '@media': {
        // 모션 줄이기 설정을 켠 사용자에게는 크기를 바꾸지 않는다.
        '(prefers-reduced-motion: no-preference)': {
          selectors: { [`${enabled}[${pressedAttribute}]`]: pressedStyle },
        },
        // 마우스는 :active로 충분하다. 터치의 :active는 iOS에서 늦거나 빠져서 속성으로 처리한다.
        '(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)': {
          selectors: { [`${enabled}:active`]: pressedStyle },
        },
      },
    },
  },
});
