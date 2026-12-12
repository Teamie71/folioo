import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

const borderWidth = '0.0625rem';
const paddingInline = `calc(${vars.spacing.sm} - ${borderWidth})`;
const paddingBlock = `calc(${vars.spacing.xs} - ${borderWidth})`;

export const row = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: vars.spacing.sm,
      minInlineSize: 0,
      maxInlineSize: '100%',
      color: vars.color.text.default,
    },
  },
});

export const size = { m: text.header.h5, l: text.header.h4 };

export const layout = styleVariants({
  fixed: {
    '@layer': {
      [componentLayer]: {
        inlineSize: '26.5625rem',
      },
    },
  },
  mobile: {
    '@layer': {
      [componentLayer]: {
        inlineSize: '100%',
        gap: vars.spacing.lg,
        alignItems: 'start',
        selectors: {
          '&[data-mode="edit"]': {
            gap: vars.spacing.md,
            alignItems: 'center',
          },
        },
      },
    },
  },
  hug: {},
});

export const value = style({
  '@layer': {
    [componentLayer]: {
      minInlineSize: 0,
      overflowWrap: 'anywhere',
    },
  },
});

export const hugValue = style({
  '@layer': {
    [componentLayer]: {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  },
});

export const fill = style({
  '@layer': {
    [componentLayer]: {
      flex: '1 1 0',
    },
  },
});

export const field = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      boxSizing: 'border-box',
      minInlineSize: 0,
      paddingInline,
      paddingBlock,
      border: `${borderWidth} solid ${vars.color.border.placeholder}`,
      borderRadius: vars.radius.md,
      backgroundColor: vars.color.bg.default,
      selectors: {
        '&:focus-within': {
          outline: `0.125rem solid ${vars.color.border.focus}`,
          outlineOffset: '0.125rem',
        },
      },
    },
  },
});

export const input = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      boxSizing: 'border-box',
      inlineSize: '100%',
      minInlineSize: 0,
      margin: 0,
      padding: vars.spacing.none,
      border: 0,
      outline: 'none',
      backgroundColor: 'transparent',
      color: 'inherit',
      font: 'inherit',
      letterSpacing: 'inherit',
    },
  },
});

export const measure = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      minInlineSize: 0,
      overflow: 'hidden',
      visibility: 'hidden',
      whiteSpace: 'pre',
    },
  },
});

export const hugInput = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: 0,
      blockSize: '100%',
      paddingInline,
      paddingBlock,
    },
  },
});

export const button = styleVariants({
  pc: {
    '@layer': {
      [componentLayer]: {
        position: 'relative',
        inlineSize: vars.spacing.xl,
        blockSize: vars.spacing.xl,
        borderRadius: vars.radius.xs,
      },
    },
  },
  mobile: {
    '@layer': {
      [componentLayer]: {
        position: 'relative',
        inlineSize: vars.spacing.lg,
        blockSize: vars.spacing.lg,
        borderRadius: vars.radius.xs,
      },
    },
  },
});

export const editButton = style({
  '@layer': {
    [componentLayer]: {
      selectors: { '&:enabled': { color: vars.color.icon.default } },
    },
  },
});

export const doneButton = style({
  '@layer': {
    [componentLayer]: {
      selectors: { '&:enabled': { color: vars.color.icon.primary } },
    },
  },
});

export const pencil = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      top: '15.15%',
      left: '12.8%',
    },
  },
});
