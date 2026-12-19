import { text, vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

export const row = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'flex-start',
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
        selectors: {
          '&[data-mode="edit"]': { gap: vars.spacing.md },
        },
      },
    },
  },
  hug: {},
});

export const value = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      minInlineSize: 0,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'anywhere',
    },
  },
});

export const singleLineValue = style({
  '@layer': {
    [componentLayer]: {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'pre',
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
      paddingInline: vars.spacing.sm,
      selectors: {
        '&[data-editing]': {
          paddingBlock: vars.spacing.xs,
          marginBlock: `calc(-1 * ${vars.spacing.xs})`,
          borderRadius: vars.radius.md,
          backgroundColor: vars.color.bg.default,
          boxShadow: `inset 0 0 0 1px ${vars.color.border.placeholder}`,
        },
      },
      '@media': {
        '(forced-colors: active)': {
          selectors: {
            '&[data-editing]': { outline: '1px solid CanvasText' },
            '&[data-editing]:focus-within': { outline: '2px solid Highlight' },
          },
        },
      },
    },
  },
});

export const mobileField = style({
  '@layer': {
    [componentLayer]: {
      paddingBlock: vars.spacing.xs,
      selectors: {
        '&[data-editing]': { marginBlock: 0 },
      },
    },
  },
});

export const input = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetBlockStart: vars.spacing.xs,
      insetInlineStart: vars.spacing.sm,
      boxSizing: 'border-box',
      inlineSize: `calc(100% - 2 * ${vars.spacing.sm})`,
      blockSize: '1lh',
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
    [componentLayer]: { visibility: 'hidden', whiteSpace: 'pre', overflow: 'hidden' },
  },
});

export const button = styleVariants({
  pc: {
    '@layer': {
      [componentLayer]: {
        position: 'relative',
        inlineSize: vars.spacing.xl,
        blockSize: vars.spacing.xl,
        marginBlockStart: `max(0px, calc((1lh - ${vars.spacing.xl}) / 2))`,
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
        marginBlockStart: `calc(${vars.spacing.xs} + (1lh - ${vars.spacing.lg}) / 2)`,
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
      selectors: {
        '&:enabled:not([aria-disabled="true"])': { color: vars.color.icon.primary },
        '&[aria-disabled="true"]': { color: vars.color.icon.default, cursor: 'not-allowed' },
      },
    },
  },
});

export const doneIcon = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: 0,
      margin: 'auto',
      inlineSize: '83.333333%',
      blockSize: '83.333333%',
    },
  },
});

globalStyle(`${doneIcon} > path`, {
  '@layer': {
    [componentLayer]: { fill: 'currentColor' },
  },
});

export const pencil = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: '15.15% 15.15% 0.78% 12.8%',
      inlineSize: '72.05%',
      blockSize: '84.07%',
    },
  },
});
