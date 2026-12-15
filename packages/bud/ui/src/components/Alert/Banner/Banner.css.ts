import { text, vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';

// Banner는 OBT 공지 시안 하나뿐이라 배경 그라데이션을 토큰 없이 시안 값으로 둔다.
const obtBackground = 'linear-gradient(90deg, #FFFDE5 0%, #FFF1FE 100%)';

/** PC 내용 너비. 시안은 1024이고, 사용처가 `contentWidth`로 화면 그리드에 맞춘다. */
export const contentWidthVar = '--bud-banner-content-width';

const surface = {
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  width: '100%',
  minWidth: 0,
  background: obtBackground,
  color: vars.color.text.default,
} as const;

export const layout = styleVariants({
  // Figma PC: 상하 spacing-sm · 좌우 spacing-xl, 내용은 가운데 정렬
  desktop: {
    '@layer': {
      [componentLayer]: {
        ...surface,
        justifyContent: 'center',
        padding: `${vars.spacing.sm} ${vars.spacing.xl}`,
      },
    },
  },
  // Figma 모바일: 상하 spacing-sm · 좌우 spacing-md, 내용과 닫기는 양끝
  mobile: {
    '@layer': {
      [componentLayer]: {
        ...surface,
        justifyContent: 'space-between',
        gap: vars.spacing.xs,
        padding: `${vars.spacing.sm} ${vars.spacing.md}`,
      },
    },
  },
});

/** PC 내용 줄. 왼쪽(Tag · 메시지)과 오른쪽(액션 · 닫기)을 양끝에 둔다. */
export const desktopContent = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: vars.spacing['4xl'],
      width: '100%',
      maxWidth: `var(${contentWidthVar}, 1024px)`,
      minWidth: 0,
    },
  },
});

/** Tag · 메시지 묶음. PC spacing-lg, 모바일 spacing-xs */
export const lead = styleVariants({
  desktop: {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'center',
        gap: vars.spacing.lg,
        minWidth: 0,
      },
    },
  },
  mobile: {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'center',
        gap: vars.spacing.xs,
        minWidth: 0,
      },
    },
  },
});

/** 모바일에서 액션이 있으면 Tag · 메시지 전체가 링크가 된다. */
export const mobileLink = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        margin: 0,
        padding: 0,
        border: 0,
        background: 'transparent',
        color: 'inherit',
        font: 'inherit',
        textAlign: 'start',
        textDecoration: 'none',
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
        '@media': {
          '(prefers-reduced-motion: no-preference)': { transition: pressTransition },
        },
        selectors: {
          // TextButton · IconButton과 같은 1.5px 링 + 2px 간격
          '&:focus-visible': {
            outline: `1.5px solid ${vars.color.border.primary}`,
            outlineOffset: 2,
            borderRadius: vars.radius.xs,
          },
        },
      },
    },
  },
]);

/** 오른쪽 조작(액션 · 닫기). 시안과 레거시 모두 spacing-4xl(60) */
export const controls = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      flexShrink: 0,
      gap: vars.spacing['4xl'],
    },
  },
});

const tagBase = {
  boxSizing: 'border-box',
  display: 'inline-flex',
  alignItems: 'center',
  flexShrink: 0,
  borderRadius: vars.radius.full,
  backgroundColor: vars.color.bg.default,
  color: vars.color.text.primary,
  whiteSpace: 'nowrap',
} as const;

export const tag = styleVariants({
  // PC: 좌우 spacing-xl + spacing-2xs(28) · 상하 spacing-2xs, body2 semibold
  desktop: [
    text.body.body2.semibold,
    {
      '@layer': {
        [componentLayer]: {
          ...tagBase,
          padding: `${vars.spacing['2xs']} calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
        },
      },
    },
  ],
  // 모바일: 좌우 spacing-sm · 상하 spacing-3xs, caption1 bold
  mobile: [
    text.caption.caption1.bold,
    {
      '@layer': {
        [componentLayer]: {
          ...tagBase,
          padding: `${vars.spacing['3xs']} ${vars.spacing.sm}`,
        },
      },
    },
  ],
});

const messageBase = {
  margin: 0,
  minWidth: 0,
  wordBreak: 'keep-all',
  overflowWrap: 'anywhere',
} as const;

export const message = styleVariants({
  desktop: [text.body.body2.regular, { '@layer': { [componentLayer]: messageBase } }],
  mobile: [text.caption.caption2, { '@layer': { [componentLayer]: messageBase } }],
});

// 강조 문구는 굵기만 바꾸고 크기는 메시지를 따른다.
// Figma 시안: PC body2/bold, 모바일 semibold(12)
globalStyle(`${message.desktop} strong`, {
  '@layer': {
    [componentLayer]: { fontWeight: vars.typography.body.body2.bold.weight },
  },
});
globalStyle(`${message.mobile} strong`, {
  '@layer': {
    [componentLayer]: { fontWeight: vars.typography.caption.caption1.semibold.weight },
  },
});

export const arrow = style({
  '@layer': { [componentLayer]: { whiteSpace: 'nowrap' } },
});

/** 스크린 리더에만 읽히는 글자 */
export const visuallyHidden = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      margin: -1,
      padding: 0,
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      whiteSpace: 'nowrap',
      border: 0,
    },
  },
});

export const close = style({
  '@layer': { [componentLayer]: { flexShrink: 0 } },
});
