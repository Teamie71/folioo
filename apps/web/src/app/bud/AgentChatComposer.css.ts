import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '@/styles/layers.css';

const agentShadow = `0 1px 4px ${vars.shadowColor.default}, inset 0 2px 4px ${vars.shadowColor.chatInner}`;

export const composer = style({
  '@layer': {
    [componentLayer]: {
      overflow: 'clip',
      borderRadius: vars.radius['2xl'],
      backgroundColor: vars.color.bg.default,
      boxShadow: agentShadow,
      transition: 'height 220ms cubic-bezier(0.4, 0, 0.2, 1)',
      '@media': {
        '(prefers-reduced-motion: reduce)': { transition: 'none' },
      },
    },
  },
});

export const content = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) auto',
      alignItems: 'end',
      rowGap: vars.spacing.xs,
      boxSizing: 'border-box',
      minInlineSize: 0,
      minBlockSize: '3rem',
      paddingBlock: vars.spacing.xs,
      paddingInlineEnd: vars.spacing.sm,
      selectors: {
        '&[data-expanded]': {
          paddingBlockStart: vars.spacing.md,
          rowGap: vars.spacing['2xs'],
        },
      },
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

const messageText = style({
  '@layer': {
    [componentLayer]: {
      fontFamily: 'inherit',
      fontSize: inputTypography.size,
      fontWeight: inputTypography.weight,
      lineHeight: inputTypography.lineHeight,
      letterSpacing: inputTypography.letterSpacing,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'anywhere',
    },
  },
});

export const input = style([
  messageText,
  {
    '@layer': {
      [componentLayer]: {
        alignSelf: 'center',
        gridColumn: 1,
        maxBlockSize: '8rem',
        overflowY: 'auto',
        borderRadius: vars.radius.xs,
        selectors: {
          '&:focus-visible': { outline: 'none' },
          [`${content}[data-expanded] > &`]: { gridColumn: '1 / -1' },
        },
      },
    },
  },
]);

export const measure = style([
  messageText,
  {
    '@layer': {
      [componentLayer]: {
        position: 'absolute',
        gridArea: '1 / 1 / 2 / 2',
        insetInline: 0,
        insetBlockStart: 0,
        visibility: 'hidden',
        pointerEvents: 'none',
      },
    },
  },
]);

export const actions = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      gridColumn: 2,
      justifySelf: 'end',
      alignItems: 'center',
      gap: vars.spacing.xs,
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
      marginBlockEnd: vars.spacing['2xs'],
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
