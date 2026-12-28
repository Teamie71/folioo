import { vars } from '@bud-design/tokens';
import { createVar, globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';
import {
  pressedAttribute,
  pressedStyle,
  pressMedia,
  pressRest,
  pressTransition,
} from '../../../interactions/Press/Press.css';

/** 표시 배경 · 윤곽 · 체크(가로선) 색. 모양과 상태에 따라 바뀐다. */
const fillColor = createVar();
const borderColor = createVar();
const markColor = createVar();

const label = vars.typography.body.body2.regular;

/**
 * 상태 전환. 체크·가로선은 바로 나타나고 바로 숨는다(표시 전환·색에 transition 없음).
 * 배경과 테두리 색만 200ms 동안 바뀌고, 해제할 때도 200ms 동안 돌아온다.
 */
const colorTransition = '200ms ease-out';
const description = vars.typography.caption.caption1.regular;

/**
 * 실제 입력. 화면에서는 감추고 표시(indicator)가 상태를 그린다.
 * 라벨을 눌러도, Space를 눌러도 이 입력이 바뀐다.
 */
export const input = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      margin: -1,
      padding: 0,
      border: 0,
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
      opacity: 0,
    },
  },
});

/** 체크 표시만 선택 영역인 입력. 포커스 링을 표시에 그린다. */
export const controlInput = style({});

/**
 * Figma Checkbox (14871:427).
 * 표시와 라벨 사이 spacing-sm(12, 결정 사항), 라벨 body2/regular color/text/default.
 * 보조 문구는 caption1/regular, 라벨과 spacing-2xs, 라벨 시작선에 맞춘다.
 */
export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      flexDirection: 'column',
      // 라벨 행이 보조 문구나 바깥 너비만큼 늘어나지 않게 한다. 늘어나면 빈 곳을 눌러도 체크된다.
      alignItems: 'flex-start',
      gap: vars.spacing['2xs'],
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      color: vars.color.text.default,
    },
  },
});

export const row = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'flex-start',
      gap: vars.spacing.sm,
    },
  },
});

/** 누를 수 있는 영역(`selectArea`에 따라 표시 · 라벨 행 · 블록). */
export const hitArea = style({
  '@layer': {
    [componentLayer]: {
      cursor: 'pointer',
      WebkitTapHighlightColor: 'transparent',
      selectors: {
        '[data-disabled] &, &[data-disabled]': { cursor: 'not-allowed' },
      },
    },
  },
});

/** 표시 자리. 라벨 첫 줄(줄높이 24)의 가운데에 20 표시를 둔다. */
export const control = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'inline-flex',
      flexShrink: 0,
      marginBlock: `calc((${label.lineHeight} - ${vars.spacing.lg}) / 2)`,
    },
  },
});

export const compactControl = style({
  '@layer': {
    [componentLayer]: {
      marginBlock: `calc((${description.lineHeight} - ${vars.spacing.lg}) / 2)`,
    },
  },
});

export const labelText = style({
  '@layer': {
    [componentLayer]: {
      fontSize: label.size,
      fontWeight: label.weight,
      lineHeight: label.lineHeight,
      letterSpacing: label.letterSpacing,
      selectors: {
        // 비활성화 라벨은 color/text/unactive
        '[data-disabled] &': { color: vars.color.text.unactive },
      },
    },
  },
});

export const compactLabelText = style({
  '@layer': {
    [componentLayer]: {
      fontSize: description.size,
      fontWeight: description.weight,
      lineHeight: description.lineHeight,
      letterSpacing: description.letterSpacing,
    },
  },
});

export const descriptionText = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      paddingLeft: `calc(${vars.spacing.lg} + ${vars.spacing.sm})`,
      fontSize: description.size,
      fontWeight: description.weight,
      lineHeight: description.lineHeight,
      letterSpacing: description.letterSpacing,
    },
  },
});

/**
 * 표시 영역 spacing-lg(20). 상태 색은 입력의 :checked · :indeterminate · :disabled로 정한다.
 * 눌림 모션(0.95)은 표시에만 준다. 라벨을 누르든 블록을 누르든 표시만 줄어든다.
 */
/**
 * 마우스 · Space: 라벨을 누르면 연결된 입력도 :active가 된다(HTML 명세).
 * 터치: 라벨·블록에 붙인 pressEvents의 속성으로 처리한다. 비활성 입력은 줄어들지 않는다.
 */
const enabledInput = `${input}:not(:disabled)`;

export const indicator = style([
  {
    '@layer': {
      [componentLayer]: {
        ...pressRest,
        '@media': {
          [pressMedia.touch]: {
            selectors: { [`[${pressedAttribute}] ${enabledInput} ~ &`]: pressedStyle },
          },
          [pressMedia.pointer]: {
            selectors: { [`${enabledInput}:active ~ &`]: pressedStyle },
          },
        },
      },
    },
  },
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        flexShrink: 0,
        width: vars.spacing.lg,
        height: vars.spacing.lg,
        boxSizing: 'border-box',
        color: markColor,
        transition: `background-color ${colorTransition}, border-color ${colorTransition}, ${pressTransition}`,
        selectors: {
          [`${controlInput}:focus-visible ~ &`]: {
            outline: `1.5px solid ${vars.color.border.focus}`,
            outlineOffset: 2,
          },
        },
      },
    },
  },
]);

const disabledState = {
  vars: {
    [fillColor]: vars.color.bg.subtle,
    [borderColor]: vars.color.border.divider,
    [markColor]: vars.color.border.divider,
  },
};
const disabledMark = { vars: { [markColor]: vars.color.icon.default } };

/**
 * 모양별 외형.
 * Square: 테두리 1px, radius-xs. Unchecked · Checked 테두리는 color/border/focus(시안).
 * Circle: 원 윤곽 2px. Unchecked는 윤곽과 체크가 color/border/button, Checked는 color/border/primary.
 * Mixed는 두 모양 모두 color/bg/primary · color/border/primary · 흰 가로선.
 * Disabled는 color/bg/subtle · color/border/divider, 체크·가로선은 color/icon/default.
 * Disabled 원형의 미선택 체크는 윤곽과 같은 color/border/divider로 둔다.
 */
export const shape = styleVariants({
  square: {
    '@layer': {
      [componentLayer]: {
        vars: {
          [fillColor]: vars.color.bg.default,
          [borderColor]: vars.color.border.focus,
          [markColor]: vars.color.icon.inverse,
        },
        borderRadius: vars.radius.xs,
        border: `1px solid ${borderColor}`,
        background: fillColor,
        selectors: {
          [`${input}:checked ~ &`]: { vars: { [fillColor]: vars.color.bg.primary } },
          [`${input}:indeterminate ~ &`]: {
            vars: { [fillColor]: vars.color.bg.primary, [borderColor]: vars.color.border.primary },
          },
          [`${input}:disabled ~ &`]: disabledState,
          [`${input}:disabled:checked ~ &, ${input}:disabled:indeterminate ~ &`]: disabledMark,
        },
      },
    },
  },
  circle: {
    '@layer': {
      [componentLayer]: {
        position: 'relative',
        vars: {
          [fillColor]: vars.color.bg.default,
          [borderColor]: vars.color.border.button,
          [markColor]: vars.color.border.button,
        },
        borderRadius: vars.radius.full,
        selectors: {
          [`${input}:checked ~ &, ${input}:indeterminate ~ &`]: {
            vars: {
              [fillColor]: vars.color.bg.primary,
              [borderColor]: vars.color.border.primary,
              [markColor]: vars.color.icon.inverse,
            },
          },
          [`${input}:disabled ~ &`]: disabledState,
          [`${input}:disabled:checked ~ &, ${input}:disabled:indeterminate ~ &`]: disabledMark,
        },
      },
    },
  },
});

export const agreementRow = style({ '@layer': { [componentLayer]: { alignItems: 'center' } } });
export const agreementControl = style({ '@layer': { [componentLayer]: { marginBlock: 0 } } });
const agreementSize = `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`;

export const agreementDescription = style({
  '@layer': {
    [componentLayer]: { paddingLeft: `calc(${agreementSize} + ${vars.spacing.sm})` },
  },
});

export const agreementIndicator = style({
  '@layer': {
    [componentLayer]: {
      width: agreementSize,
      height: agreementSize,
      selectors: {
        [`${input}:not(:disabled, :checked, :indeterminate) ~ &`]: {
          vars: {
            [fillColor]: 'transparent',
            [borderColor]: vars.color.icon.default,
            [markColor]: vars.color.icon.default,
          },
        },
      },
    },
  },
});

/** 원형 체크박스(20px Circle · 28px 약관 동의)는 @bud-design/icons의 CheckCircleIcon을 사용한다. */
export const circleIcon = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      width: '100%',
      height: '100%',
      overflow: 'visible',
    },
  },
});

globalStyle(`${circleIcon} > path`, {
  '@layer': {
    [componentLayer]: {
      vectorEffect: 'non-scaling-stroke',
    },
  },
});

globalStyle(`${circleIcon} > path:first-of-type`, {
  '@layer': {
    [componentLayer]: {
      fill: fillColor,
      stroke: borderColor,
      // 원형은 SVG 원이 배경·테두리라서 fill · stroke를 같은 200ms로 바꾼다.
      transition: `fill ${colorTransition}, stroke ${colorTransition}`,
    },
  },
});

globalStyle(`${circleIcon} > path:nth-of-type(2)`, {
  '@layer': {
    [componentLayer]: {
      stroke: markColor,
    },
  },
});

globalStyle(`${input}:indeterminate ~ ${indicator} ${circleIcon} > path:nth-of-type(2)`, {
  '@layer': {
    [componentLayer]: {
      display: 'none',
    },
  },
});

/** 원형 Mixed 가로선. 20px(8.67px)·28px(11.33px) 모두 기존 1/3 + 양끝 캡(2px) 비율을 유지한다. */
export const circleDash = style({
  '@layer': {
    [componentLayer]: {
      display: 'none',
      position: 'absolute',
      inset: 0,
      margin: 'auto',
      width: 'calc(100% / 3 + 2px)',
      height: '2px',
      borderRadius: vars.radius.full,
      backgroundColor: markColor,
      pointerEvents: 'none',
      selectors: {
        [`${input}:indeterminate ~ ${indicator} &`]: { display: 'block' },
      },
    },
  },
});

export const svg = style({
  '@layer': {
    [componentLayer]: { display: 'block', width: '100%', height: '100%', overflow: 'visible' },
  },
});

/** 사각형 체크는 Checked에서만 보인다. */
export const squareCheck = style({
  '@layer': {
    [componentLayer]: {
      display: 'none',
      selectors: {
        [`${input}:checked:not(:indeterminate) ~ ${indicator} &`]: { display: 'inline' },
      },
    },
  },
});

/** Mixed 가로선. 시안이 없는 신규 제안이라 체크와 같은 굵기 2로 그린다. */
export const dash = style({
  '@layer': {
    [componentLayer]: {
      display: 'none',
      selectors: {
        [`${input}:indeterminate ~ ${indicator} &`]: { display: 'inline' },
      },
    },
  },
});

/**
 * 블록 전체가 선택 영역. 맵 블록처럼 화면 요소를 감싼다.
 * 포커스 링은 블록에 그리고, 모서리는 맵 블록과 같은 radius-md를 기본으로 둔다(className으로 바꾼다).
 */
export const block = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'inline-flex',
      borderRadius: vars.radius.md,
      selectors: {
        [`&:has(${input}:focus-visible)`]: {
          outline: `1.5px solid ${vars.color.border.focus}`,
          outlineOffset: 2,
        },
      },
    },
  },
});

/** 시안: 블록 왼쪽 위 모서리에서 바깥으로 6씩 나온 위치(맵 블록 선택). */
export const blockIndicator = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      top: -6,
      left: -6,
      pointerEvents: 'none',
    },
  },
});
