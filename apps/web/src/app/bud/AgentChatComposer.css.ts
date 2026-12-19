import { text, vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

import { componentLayer } from '@/styles/layers.css';

const agentShadow = `0 1px 4px ${vars.shadowColor.default}, inset 0 2px 4px ${vars.shadowColor.chatInner}`;

export const composer = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) auto',
      alignItems: 'end',
      rowGap: vars.spacing.xs,
      boxSizing: 'border-box',
      minInlineSize: 0,
      minBlockSize: '3rem',
      paddingBlock: vars.spacing.xs,
      paddingInlineEnd: vars.spacing.sm,
      borderRadius: vars.radius['2xl'],
      backgroundColor: vars.color.bg.default,
      boxShadow: agentShadow,
    },
  },
});

const inset = style({
  '@layer': {
    [componentLayer]: {
      paddingInlineStart: vars.spacing.xl,
      columnGap: vars.spacing.xs,
    },
  },
});

export const layout = {
  panel: style({
    '@layer': {
      [componentLayer]: {
        paddingInlineStart: vars.spacing.md,
        columnGap: vars.spacing.md,
      },
    },
  }),
  wide: inset,
  sheet: inset,
};

const inputTypography = vars.typography.body.body2.regular;

export const input = style({
  '@layer': {
    [componentLayer]: {
      alignSelf: 'center',
      fontSize: inputTypography.size,
      fontWeight: inputTypography.weight,
      lineHeight: inputTypography.lineHeight,
      letterSpacing: inputTypography.letterSpacing,
      maxBlockSize: '8rem',
      overflowY: 'auto',
      borderRadius: vars.radius.xs,
      selectors: {
        '&:focus-visible': { outline: 'none' },
      },
    },
  },
});

globalStyle(`form:has(textarea.${input}:focus-visible)`, {
  '@layer': {
    [componentLayer]: {
      outline: `0.125rem solid ${vars.color.border.primary}`,
      outlineOffset: vars.spacing['3xs'],
    },
  },
});

export const actions = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      gap: vars.spacing.xs,
    },
  },
});

export const attach = style({
  '@layer': {
    [componentLayer]: {
      borderRadius: vars.radius.full,
      selectors: {
        '&:enabled': { color: vars.color.icon.default },
      },
      '@media': {
        '(hover: hover)': {
          selectors: {
            '&:enabled:hover': { color: vars.color.icon.defaultHover },
          },
        },
      },
    },
  },
});

export const stop = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      inlineSize: vars.spacing.sm,
      blockSize: vars.spacing.sm,
      borderRadius: vars.radius['2xs'],
      backgroundColor: 'currentColor',
    },
  },
});

export const attachment = style({
  '@layer': {
    [componentLayer]: {
      gridColumn: '1 / -1',
      minInlineSize: 0,
      maxInlineSize: '100%',
    },
  },
});

export const error = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        marginBlock: vars.spacing.xs,
        color: vars.color.text.error,
      },
    },
  },
]);
