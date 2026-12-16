import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { color, radius, spacing, shadowColor } = vars;
const outline = `inset 0 0 0 1px ${color.border.button}`;

export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'flex-end',
      gap: spacing.md,
      boxSizing: 'border-box',
      minWidth: 0,
      borderRadius: radius.xl,
      color: color.text.default,
      backgroundColor: color.bg.default,
      textDecoration: 'none',
      ':focus-visible': {
        outline: `2px solid ${color.border.focus}`,
        outlineOffset: spacing['3xs'],
      },
      '@media': {
        '(forced-colors: active)': { border: '1px solid LinkText' },
      },
    },
  },
});

export const size = styleVariants({
  default: {
    '@layer': {
      [componentLayer]: {
        padding: `${spacing.xl} ${spacing['2xl']}`,
        boxShadow: `${outline}, 0 4px 8px ${shadowColor.overlay}`,
        '@media': {
          '(hover: hover)': {
            ':hover': { boxShadow: `${outline}, 0 6px 16px ${shadowColor.overlay}` },
          },
        },
      },
    },
  },
  compact: {
    '@layer': {
      [componentLayer]: { padding: spacing.lg, boxShadow: outline },
    },
  },
});

export const content = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flex: 1,
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: spacing.lg,
      minWidth: 0,
      overflowWrap: 'anywhere',
    },
  },
});

export const title = {
  default: text.body.body1.medium,
  compact: text.body.body2.semibold,
};

export const tag = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        maxWidth: '100%',
        padding: `${spacing['2xs']} ${spacing.sm}`,
        borderRadius: radius.full,
        backgroundColor: color.bg.default,
        boxShadow: outline,
      },
    },
  },
]);

const dateBase = style({
  '@layer': {
    [componentLayer]: { color: color.text.secondary, whiteSpace: 'nowrap' },
  },
});

export const date = styleVariants({
  default: [dateBase, text.body.body2.regular],
  compact: [dateBase, text.caption.caption1.regular],
});
