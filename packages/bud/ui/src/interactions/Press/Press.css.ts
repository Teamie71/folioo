import { createVar, style } from '@vanilla-extract/css';
import { componentLayer } from '../../layers.css';

/**
 * 버튼류 공통 눌림 모션.
 * 정책: 누를 수 있는 버튼은 배경·테두리 유무와 관계없이 모두 적용한다(Ghost, TextButton 포함).
 * Checkbox처럼 라벨을 눌러 바꾸는 입력은 표시에만 적용한다(아래 `pressRest` · `pressedStyle` · `pressMedia`).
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
export const pressedStyle = { scale: pressScale, vars: { [pressDuration]: pressInDuration } };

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

/**
 * 누르는 곳과 줄어드는 곳이 다를 때 쓰는 조각. 예: Checkbox는 라벨이나 블록을 눌러도 체크 표시만 줄어든다.
 * vanilla-extract는 .css.ts에서 함수를 내보낼 수 없어서, 조각을 내보내고 사용처가 선택자를 붙인다.
 * - `pressRest`: 줄어들 요소 기본값(손을 뗄 때 시간)
 * - `pressedStyle`: 눌렸을 때
 * - `pressMedia.touch`: 터치 속성(`[data-bud-pressed]`) 선택자를 둘 미디어 조건
 * - `pressMedia.pointer`: 마우스·키보드 :active 선택자를 둘 미디어 조건
 */
export const pressRest = { vars: { [pressDuration]: pressOutDuration } };
export const pressMedia = {
  touch: '(prefers-reduced-motion: no-preference)',
  pointer: '(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)',
};
