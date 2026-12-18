import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

export const field = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gap: vars.spacing.md,
      minInlineSize: 0,
    },
  },
});

export const header = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: vars.spacing.xs,
      rowGap: vars.spacing['2xs'],
    },
  },
});

export const label = style([
  text.header.h5,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'baseline',
        gap: vars.spacing['2xs'],
        minInlineSize: 0,
        color: vars.color.text.default,
        overflowWrap: 'anywhere',
      },
    },
  },
]);

export const required = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
      color: vars.color.text.error,
    },
  },
});

export const error = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        minInlineSize: 0,
        maxInlineSize: '100%',
        margin: 0,
        color: vars.color.text.error,
        overflowWrap: 'anywhere',
      },
    },
  },
]);

const control = style([
  text.body.body2.regular,
  {
    '@layer': {
      [componentLayer]: {
        display: 'block',
        boxSizing: 'border-box',
        inlineSize: '100%',
        minInlineSize: 0,
        minBlockSize: '3rem',
        paddingInline: vars.spacing.lg,
        paddingBlock: vars.spacing.sm,
        border: 0,
        boxShadow: `inset 0 0 0 1px ${vars.color.border.placeholder}`,
        borderRadius: vars.radius.md,
        backgroundColor: vars.color.bg.default,
        color: vars.color.text.default,
      },
    },
  },
]);

export const input = style([
  control,
  {
    '@layer': {
      [componentLayer]: {
        selectors: {
          '&::placeholder': {
            color: vars.color.text.placeholder,
            opacity: 1,
          },
          '&:not(:focus)': {
            textOverflow: 'ellipsis',
          },
          '&:focus-visible': {
            outline: 'none',
            boxShadow: `inset 0 0 0 1px ${vars.color.border.focus}`,
          },
        },
        '@media': {
          '(forced-colors: active)': {
            selectors: {
              '&:focus-visible': { outline: '2px solid Highlight' },
            },
          },
        },
      },
    },
  },
]);

export const value = style([
  control,
  {
    '@layer': {
      [componentLayer]: {
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
      },
    },
  },
]);
