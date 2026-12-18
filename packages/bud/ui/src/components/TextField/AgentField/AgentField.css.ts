import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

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

export const input = style({
  '@layer': {
    [componentLayer]: {
      alignSelf: 'center',
      fontSize: vars.typography.body.body2.regular.size,
      lineHeight: vars.typography.body.body2.regular.lineHeight,
      maxBlockSize: '8rem',
      borderRadius: vars.radius.xs,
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

export const attachment = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        gridColumn: '1 / -1',
        display: 'flex',
        alignItems: 'center',
        justifySelf: 'start',
        gap: vars.spacing.xs,
        minInlineSize: 0,
        maxInlineSize: '100%',
        paddingInline: vars.spacing.xs,
        paddingBlock: vars.spacing['2xs'],
        border: `1px solid ${vars.color.border.placeholder}`,
        borderRadius: vars.radius.md,
        color: vars.color.text.default,
      },
    },
  },
]);

export const fileName = style({
  '@layer': {
    [componentLayer]: {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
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
