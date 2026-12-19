import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

export const field = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      boxSizing: 'border-box',
      inlineSize: '100%',
      minInlineSize: 0,
      minBlockSize: '3rem',
      gap: vars.spacing.xs,
      paddingInline: vars.spacing.lg,
      paddingBlock: vars.spacing.sm,
      border: 0,
      boxShadow: `inset 0 0 0 1px ${vars.color.border.placeholder}`,
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.default,
      selectors: {
        '&:has(> input:focus)': {
          boxShadow: `inset 0 0 0 1px ${vars.color.border.primary}`,
        },
      },
      '@media': {
        '(forced-colors: active)': {
          selectors: {
            '&:has(> input:focus)': { outline: '1px solid Highlight', outlineOffset: -1 },
          },
        },
      },
    },
  },
});

export const input = style([
  text.body.body2.regular,
  {
    '@layer': {
      [componentLayer]: {
        appearance: 'none',
        flex: '1 1 0',
        minInlineSize: 0,
        margin: 0,
        padding: vars.spacing.none,
        border: 0,
        outline: 'none',
        backgroundColor: 'transparent',
        color: vars.color.text.default,
        selectors: {
          '&::placeholder': {
            color: vars.color.text.placeholder,
            opacity: 1,
          },
          '&::-webkit-search-cancel-button': {
            display: 'none',
          },
        },
      },
    },
  },
]);

export const searchButton = style({
  '@layer': {
    [componentLayer]: {
      inlineSize: vars.spacing.xl,
      blockSize: vars.spacing.xl,
      color: vars.color.icon.strong,
      borderRadius: vars.radius.xs,
    },
  },
});
