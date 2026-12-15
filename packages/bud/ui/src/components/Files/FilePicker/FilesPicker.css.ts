import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

export const root = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        padding: 0,
        border: 0,
        backgroundColor: 'transparent',
        color: vars.color.icon.default,
        cursor: 'pointer',
        transition: pressTransition,
        selectors: { '&:disabled': { cursor: 'default' } },
      },
    },
  },
]);

export const area = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      minHeight: '11.125rem',
      flexDirection: 'column',
      gap: vars.spacing.sm,
      paddingInline: vars.spacing.sm,
      borderWidth: 1,
      borderStyle: 'solid',
      borderColor: vars.color.border.primary,
      borderRadius: vars.radius.lg,
      backgroundColor: vars.color.bg.default,
    },
  },
});

export const label = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.secondary,
        textAlign: 'center',
        overflowWrap: 'anywhere',
      },
    },
  },
]);

export const icon = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
      '@media': {
        '(hover: hover)': {
          selectors: { '&:enabled:hover': { color: vars.color.icon.defaultHover } },
        },
      },
    },
  },
});

export const iconHover = style({
  '@layer': {
    [componentLayer]: {
      color: vars.color.icon.defaultHover,
    },
  },
});
