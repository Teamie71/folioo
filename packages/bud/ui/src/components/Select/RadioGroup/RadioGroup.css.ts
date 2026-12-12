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

/**
 * Figma RadioGroup (14871:595). Appearance: Row · Chip · Scale · Card.
 * 실제 입력은 네이티브 radio를 감추고, 보기(label)가 상태를 그린다.
 * 상태 색은 입력의 :checked · :disabled · :focus-visible로 정한다.
 */

const desktop = 'screen and (min-width: 48rem)';
const typo = (token: {
  size: string;
  weight: string;
  lineHeight: string;
  letterSpacing: string;
}) => ({
  fontSize: token.size,
  fontWeight: token.weight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});

/** 배경 · 테두리 · 글자 색 전환. 직무 찾기 전공 확정값(150ms ease-out). */
const colorTransition = '150ms ease-out';
const colorTransitions = `background-color ${colorTransition}, border-color ${colorTransition}, color ${colorTransition}`;
const focusRing = { outline: `1.5px solid ${vars.color.border.focus}`, outlineOffset: 2 };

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

const enabledInput = `${input}:not(:disabled)`;
const checkedInput = `${input}:checked`;
const disabledInput = `${input}:disabled`;

/**
 * 보기 전체가 줄어드는 눌림(Chip · Card). 마우스·Space는 입력의 :active, 터치는 pressEvents 속성.
 * 비활성 보기는 줄어들지 않는다.
 */
const optionPress = {
  ...pressRest,
  '@media': {
    [pressMedia.touch]: {
      selectors: { [`&[${pressedAttribute}]:has(${enabledInput})`]: pressedStyle },
    },
    [pressMedia.pointer]: {
      selectors: { [`&:has(${enabledInput}:active)`]: pressedStyle },
    },
  },
};

/** 표시만 줄어드는 눌림(Row 표시 · Scale 원). 입력 뒤에 오는 형제에 붙인다. */
const indicatorPress = {
  ...pressRest,
  '@media': {
    [pressMedia.touch]: {
      selectors: { [`[${pressedAttribute}] ${enabledInput} ~ &`]: pressedStyle },
    },
    [pressMedia.pointer]: {
      selectors: { [`${enabledInput}:active ~ &`]: pressedStyle },
    },
  },
};

const hover = (rule: Record<string, unknown>) => ({
  '@media': {
    '(hover: hover)': {
      selectors: { [`&:hover:has(${enabledInput}):not(:has(${checkedInput}))`]: rule },
    },
  },
});

export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.sm,
      minWidth: 0,
      margin: 0,
      padding: 0,
      border: 0,
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      color: vars.color.text.default,
    },
  },
});

/** 질문(Group label). float로 일반 흐름에 넣어 묶음 간격을 그대로 받는다. 화면 제목은 노드로 넘긴다. */
export const legend = style({
  '@layer': {
    [componentLayer]: {
      float: 'left',
      width: '100%',
      padding: 0,
      ...typo(vars.typography.body.body2.regular),
    },
  },
});

export const requiredMark = style({
  '@layer': {
    [componentLayer]: { marginLeft: vars.spacing['3xs'], color: vars.color.text.error },
  },
});

/** 설명은 질문 바로 아래 spacing-2xs. */
export const description = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      marginTop: `calc(${vars.spacing['2xs']} - ${vars.spacing.sm})`,
      color: vars.color.text.secondary,
      ...typo(vars.typography.caption.caption2),
    },
  },
});

export const error = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      color: vars.color.text.error,
      ...typo(vars.typography.caption.caption1.regular),
    },
  },
});

/** Scale 단계 이름과 빈 오류 알림 영역을 화면 배치에서 숨긴다. */
export const srOnly = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      margin: -1,
      padding: 0,
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
    },
  },
});

/** 보기 목록 배치. Card는 화면 배치를 className으로 받는다. */
export const options = styleVariants({
  row: {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: vars.spacing.sm,
      },
    },
  },
  chip: {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexWrap: 'wrap',
        columnGap: vars.spacing.xs,
        rowGap: vars.spacing.sm,
      },
    },
  },
  scale: {
    '@layer': {
      [componentLayer]: {
        display: 'grid',
        gridAutoFlow: 'column',
        gridAutoColumns: 'minmax(0, 1fr)',
      },
    },
  },
  card: {
    '@layer': {
      [componentLayer]: { display: 'flex', flexDirection: 'column', gap: vars.spacing.sm },
    },
  },
});

const optionBase = {
  position: 'relative',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  selectors: {
    [`&:has(${disabledInput})`]: { cursor: 'not-allowed' },
  },
} as const;

/* ----------------------------------------------------------------- Row */

/**
 * Row: 사각 표시(시안). 표시 spacing-lg(20), radius-xs, 테두리 color/border/focus.
 * 선택은 color/bg/primary · 흰 체크(color/icon/inverse). 표시와 라벨 사이는 Checkbox와 같은 spacing-sm.
 * Hover는 행 배경 color/bg/hover.
 */
export const rowOption = style({
  '@layer': {
    [componentLayer]: {
      ...optionBase,
      display: 'inline-flex',
      alignItems: 'flex-start',
      gap: vars.spacing.sm,
      marginInline: `calc(-1 * ${vars.spacing['2xs']})`,
      padding: vars.spacing['2xs'],
      borderRadius: vars.radius.xs,
      transition: `background-color ${colorTransition}`,
      ...typo(vars.typography.body.body2.regular),
      '@media': {
        '(hover: hover)': {
          selectors: { [`&:hover:has(${enabledInput})`]: { background: vars.color.bg.hover } },
        },
      },
      selectors: {
        [`&:has(${disabledInput})`]: { cursor: 'not-allowed', color: vars.color.text.unactive },
      },
    },
  },
});

export const rowIndicator = style([
  { '@layer': { [componentLayer]: indicatorPress } },
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        flexShrink: 0,
        width: vars.spacing.lg,
        height: vars.spacing.lg,
        marginBlock: `calc((${vars.typography.body.body2.regular.lineHeight} - ${vars.spacing.lg}) / 2)`,
        boxSizing: 'border-box',
        border: `1px solid ${vars.color.border.focus}`,
        borderRadius: vars.radius.xs,
        background: vars.color.bg.default,
        color: vars.color.icon.inverse,
        transition: `background-color ${colorTransition}, border-color ${colorTransition}, ${pressTransition}`,
        selectors: {
          [`${checkedInput} ~ &`]: { background: vars.color.bg.primary },
          [`${disabledInput} ~ &`]: {
            background: vars.color.bg.subtle,
            borderColor: vars.color.border.divider,
            color: vars.color.icon.default,
          },
          [`${input}:focus-visible ~ &`]: focusRing,
        },
      },
    },
  },
]);

export const rowCheck = style({
  '@layer': {
    [componentLayer]: {
      display: 'none',
      width: '100%',
      height: '100%',
      selectors: { [`${checkedInput} ~ * &`]: { display: 'block' } },
    },
  },
});

/* ---------------------------------------------------------------- Chip */

/**
 * Chip(직무 찾기 전공 확정). 좌우 spacing-sm · 상하 6 · radius-md, 테두리 1px color/border/button.
 * 선택: color/bg/secondary · color/border/primary · color/text/selected, semibold.
 * Hover color/bg/hover, 선택된 칩 Hover color/bg/secondary-hover. 칩 전체가 0.95로 줄어든다.
 */
export const chipOption = style([
  { '@layer': { [componentLayer]: optionPress } },
  {
    '@layer': {
      [componentLayer]: {
        ...optionBase,
        display: 'inline-flex',
        alignItems: 'center',
        boxSizing: 'border-box',
        paddingBlock: 6,
        paddingInline: vars.spacing.sm,
        border: `1px solid ${vars.color.border.button}`,
        borderRadius: vars.radius.md,
        background: vars.color.bg.default,
        color: vars.color.text.default,
        whiteSpace: 'nowrap',
        transition: `${colorTransitions}, ${pressTransition}`,
        ...typo(vars.typography.body.body2.regular),
        '@media': {
          '(hover: hover)': {
            selectors: {
              [`&:hover:has(${enabledInput}):not(:has(${checkedInput}))`]: {
                background: vars.color.bg.hover,
              },
              [`&:hover:has(${enabledInput}:checked)`]: {
                background: vars.color.bg.secondaryHover,
              },
            },
          },
        },
        selectors: {
          [`&:has(${checkedInput})`]: {
            background: vars.color.bg.secondary,
            borderColor: vars.color.border.primary,
            color: vars.color.text.selected,
            fontWeight: vars.typography.body.body2.semibold.weight,
          },
          [`&:has(${disabledInput})`]: {
            cursor: 'not-allowed',
            background: vars.color.bg.subtle,
            borderColor: vars.color.border.divider,
            color: vars.color.text.unactive,
          },
          [`&:has(${input}:focus-visible)`]: focusRing,
        },
      },
    },
  },
]);

/** 굵기가 바뀌어도 칩 너비가 그대로 되도록 semibold 글자로 자리를 잡아 둔다. */
export const chipText = style({
  '@layer': { [componentLayer]: { display: 'inline-grid' } },
});
export const chipTextLayer = style({
  '@layer': { [componentLayer]: { gridArea: '1 / 1' } },
});
export const chipTextSizer = style({
  '@layer': {
    [componentLayer]: {
      gridArea: '1 / 1',
      visibility: 'hidden',
      fontWeight: vars.typography.body.body2.semibold.weight,
    },
  },
});

/* --------------------------------------------------------------- Scale */

const toneColor = createVar();
const circleSize = createVar();
const tintAmount = createVar();
const fillAmount = createVar();

/**
 * Scale(직무 찾기 흥미). AS-IS 외형(방향 색 윤곽 30%, 같은 체크 아이콘, 크기 44 · 36 · 30)에
 * 미선택 연한 배경을 더한다. 양끝(강도 3)으로 갈수록 진하다: 미선택 12 · 7 · 4%, 선택 70 · 55 · 45%.
 * 새 색 토큰 없이 color/bg/success · color/bg/error를 섞는다. 누르면 원만 0.95로 줄어든다.
 */
export const scaleOption = style({
  '@layer': {
    [componentLayer]: {
      ...optionBase,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: `calc(${vars.spacing['3xl']} + ${vars.spacing['2xs']})`,
    },
  },
});

export const scaleTone = styleVariants({
  agree: { vars: { [toneColor]: vars.color.bg.success } },
  disagree: { vars: { [toneColor]: vars.color.bg.error } },
});

export const scaleStrength = styleVariants({
  3: {
    vars: {
      [circleSize]: `calc(${vars.spacing['3xl']} + ${vars.spacing['2xs']})`,
      [tintAmount]: '12%',
      [fillAmount]: '70%',
    },
  },
  2: {
    vars: {
      [circleSize]: `calc(${vars.spacing['2xl']} + ${vars.spacing['2xs']})`,
      [tintAmount]: '7%',
      [fillAmount]: '55%',
    },
  },
  1: { vars: { [circleSize]: '30px', [tintAmount]: '4%', [fillAmount]: '45%' } },
});

export const scaleCircle = style([
  { '@layer': { [componentLayer]: indicatorPress } },
  {
    '@layer': {
      [componentLayer]: {
        position: 'relative',
        display: 'block',
        flexShrink: 0,
        width: circleSize,
        height: circleSize,
        boxSizing: 'border-box',
        borderRadius: vars.radius.full,
        border: `1.5px solid color-mix(in srgb, ${toneColor} 30%, transparent)`,
        background: `color-mix(in srgb, ${toneColor} ${tintAmount}, ${vars.color.bg.default})`,
        transition: `background-color ${colorTransition}, ${pressTransition}`,
        selectors: {
          // 선택하면 체크 아이콘이 원을 채우고, 뚫린 체크 자리에는 흰 배경이 보인다(AS-IS).
          [`${checkedInput} ~ &`]: { background: vars.color.bg.default },
          [`${disabledInput} ~ &`]: {
            background: vars.color.bg.subtle,
            borderColor: vars.color.border.divider,
          },
          [`${input}:focus-visible ~ &`]: focusRing,
        },
      },
    },
  },
]);

export const scaleIcon = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: -1.5,
      display: 'none',
      width: `calc(100% + 3px)`,
      height: `calc(100% + 3px)`,
      fill: `color-mix(in srgb, ${toneColor} ${fillAmount}, transparent)`,
      selectors: {
        [`${checkedInput} ~ * &`]: { display: 'block' },
        [`${disabledInput} ~ * &`]: { fill: vars.color.border.divider },
      },
    },
  },
});

/** 양끝 라벨. caption3, color/text/default. 양끝 원 칸과 같은 너비로 두고 원 아래 가운데에 맞춘다. */
export const scaleEnds = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gridAutoFlow: 'column',
      gridAutoColumns: 'minmax(0, 1fr)',
      textAlign: 'center',
      marginTop: `calc(${vars.spacing.xs} - ${vars.spacing.sm})`,
      color: vars.color.text.default,
      ...typo(vars.typography.caption.caption3),
    },
  },
});

globalStyle(`${scaleEnds} > :last-child`, {
  '@layer': { [componentLayer]: { gridColumn: '-2 / -1' } },
});

/* ---------------------------------------------------------------- Card */

/**
 * Card(직무 찾기 가치관). 설명 위에 제목. 좌우 spacing-lg · 상하 spacing-2xl · radius-xl, 제목–설명 spacing-md.
 * 기본 color/bg/default · color/border/button · color/text/default.
 * Hover는 배경만 color/bg/hover(테두리 그대로). 선택 color/bg/secondary · color/border/primary · color/text/selected.
 * 모바일 제목 body2/semibold · 설명 caption1, PC(48rem~) 제목 body1/semibold · 설명 body2.
 * 누르면 카드 전체가 0.95로 줄어든다. 다른 선택 모션은 없다.
 */
export const cardOption = style([
  { '@layer': { [componentLayer]: optionPress } },
  {
    '@layer': {
      [componentLayer]: {
        ...optionBase,
        display: 'flex',
        flexDirection: 'column',
        gap: vars.spacing.md,
        boxSizing: 'border-box',
        paddingInline: vars.spacing.lg,
        paddingBlock: vars.spacing['2xl'],
        border: `1px solid ${vars.color.border.button}`,
        borderRadius: vars.radius.xl,
        background: vars.color.bg.default,
        color: vars.color.text.default,
        transition: `${colorTransitions}, ${pressTransition}`,
        ...hover({ background: vars.color.bg.hover }),
        selectors: {
          [`&:has(${checkedInput})`]: {
            background: vars.color.bg.secondary,
            borderColor: vars.color.border.primary,
            color: vars.color.text.selected,
          },
          [`&:has(${disabledInput})`]: {
            cursor: 'not-allowed',
            background: vars.color.bg.subtle,
            borderColor: vars.color.border.divider,
            color: vars.color.text.unactive,
          },
          [`&:has(${input}:focus-visible)`]: focusRing,
        },
      },
    },
  },
]);

export const cardTitle = style({
  '@layer': {
    [componentLayer]: {
      ...typo(vars.typography.body.body2.semibold),
      '@media': { [desktop]: typo(vars.typography.body.body1.semibold) },
    },
  },
});

export const cardDescription = style({
  '@layer': {
    [componentLayer]: {
      whiteSpace: 'pre-line',
      ...typo(vars.typography.caption.caption1.regular),
      '@media': { [desktop]: typo(vars.typography.body.body2.regular) },
    },
  },
});
