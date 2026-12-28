import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

/**
 * 그림자 임시 값 (FO-223).
 * 그림자 토큰 정리(FO-210) 후 한 번에 교체한다. `TODO(bud-shadow)`로 검색한다.
 */
// TODO(bud-shadow): Toast 그림자 (Figma 0 4 8 #000 20%, chat&card)
const toastShadow = `0 4px 8px 0 ${vars.shadowColor.overlay}`;

/** Figma의 테두리는 안쪽 선이다. 1px 테두리만큼 패딩을 줄여 높이(56px)를 시안과 맞춘다. */
const borderWidth = '1px';
const insetPadding = (y: string, x: string) =>
  `calc(${y} - ${borderWidth}) calc(${x} - ${borderWidth})`;

export const root = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'inline-flex',
      alignItems: 'center',
      gap: vars.spacing.xs,
      borderRadius: vars.radius.lg,
      backgroundColor: vars.color.bg.secondary,
      color: vars.color.text.default,
      boxShadow: toastShadow,
    },
  },
});

export const appearance = styleVariants({
  floating: {
    '@layer': {
      [componentLayer]: {
        justifyContent: 'center',
        padding: insetPadding(vars.spacing.md, vars.spacing['2xl']),
        border: `${borderWidth} solid ${vars.color.border.divider}`,
      },
    },
  },
  agent: {
    '@layer': {
      [componentLayer]: {
        justifyContent: 'flex-start',
        width: '100%',
        maxWidth: '22.5rem',
        padding: vars.spacing.sm,
        border: 0,
      },
    },
  },
});

const floatingPosition = style({
  '@layer': {
    [componentLayer]: {
      position: 'fixed',
      zIndex: 1000,
    },
  },
});

export const placement = styleVariants({
  inline: {
    '@layer': {
      [componentLayer]: {
        maxWidth: '100%',
      },
    },
  },
  bottomRight: [
    floatingPosition,
    {
      '@layer': {
        [componentLayer]: {
          right: vars.spacing.lg,
          bottom: vars.spacing.xl,
          maxWidth: `calc(100% - ${vars.spacing.lg} - ${vars.spacing.md})`,
        },
      },
    },
  ],
  anchor: [
    floatingPosition,
    {
      '@layer': {
        [componentLayer]: {
          width: 'max-content',
        },
      },
    },
  ],
});

/** Agent 토스트는 inline 배치에서도 최대 360px 규격을 유지한다. */
export const agentInline = style({
  '@layer': {
    [componentLayer]: {
      maxWidth: 'min(22.5rem, 100%)',
    },
  },
});

/** 액션이 없거나 사라지는 중인 부유 토스트는 뒤쪽 클릭을 가로막지 않는다. */
export const nonInteractive = style({
  '@layer': {
    [componentLayer]: {
      pointerEvents: 'none',
    },
  },
});

/** 주의 아이콘 크기 (색상은 ErrorIcon color="primary"에서 토큰으로 지정) */
export const icon = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      flexShrink: 0,
      width: vars.spacing.xl,
      height: vars.spacing.xl,
    },
  },
});

export const content = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flex: 1,
      alignItems: 'center',
      flexWrap: 'nowrap',
      columnGap: vars.spacing.xl,
      minWidth: 0,
    },
  },
});

export const contentAgent = style({
  '@layer': {
    [componentLayer]: {
      columnGap: vars.spacing.lg,
    },
  },
});

export const message = style([
  text.body.body2.semibold,
  {
    '@layer': {
      [componentLayer]: {
        margin: 0,
        flex: 1,
        minWidth: 0,
        color: vars.color.text.default,
        whiteSpace: 'pre-line',
        overflowWrap: 'anywhere',
        wordBreak: 'keep-all',
      },
    },
  },
]);

export const action = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
    },
  },
});
