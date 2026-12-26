import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

const { color, radius, spacing, shadowColor } = vars;
const outline = `inset 0 0 0 1px ${color.border.button}`;

export const root = style([
  pressable,
  {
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
        position: 'relative',
        cursor: 'pointer',
        transition: `box-shadow 150ms cubic-bezier(0.4, 0, 0.2, 1), ${pressTransition}`,
        ':focus-visible': {
          outline: 'none',
        },
        selectors: {
          '&:focus-visible::after': {
            content: '""',
            position: 'absolute',
            inset: 0,
            border: `2px solid ${color.border.primary}`,
            borderRadius: 'inherit',
            pointerEvents: 'none',
          },
        },
      },
    },
  },
]);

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

const dateBase = style({
  '@layer': {
    [componentLayer]: { color: color.text.secondary, whiteSpace: 'nowrap' },
  },
});

export const date = styleVariants({
  default: [dateBase, text.body.body2.regular],
  compact: [dateBase, text.caption.caption1.regular],
});
