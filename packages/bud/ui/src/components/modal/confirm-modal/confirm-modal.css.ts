import { primitive, text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

const desktop = 'screen and (min-width: 48rem)';

export const panel = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xl,
      boxSizing: 'border-box',
      width: '100%',
      maxWidth: '17.5rem',
      paddingBlock: vars.spacing['2xl'],
      paddingInline: vars.spacing.xl,
      borderRadius: vars.radius.xl,
      backgroundColor: vars.color.bg.default,
      boxShadow: vars.shadow.modal,
      textAlign: 'center',
      '@media': {
        [desktop]: {
          width: 'max-content',
          minWidth: 'min(100%, 24.75rem)',
          maxWidth: 'min(100%, 31.25rem)',
          paddingBlock: vars.spacing['4xl'],
          paddingInline: vars.spacing['3xl'],
          borderRadius: vars.radius['2xl'],
        },
      },
    },
  },
});

export const header = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.md,
    },
  },
});

export const message = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xs,
      '@media': {
        [desktop]: {
          gap: vars.spacing['2xs'],
        },
      },
    },
  },
});

export const errorIcon = style({
  '@layer': {
    [componentLayer]: {
      alignSelf: 'center',
      color: vars.color.bg.error,
    },
  },
});

export const footer = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.sm,
    },
  },
});

export const error = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        margin: 0,
        color: vars.color.text.error,
        textAlign: 'center',
        overflowWrap: 'anywhere',
        whiteSpace: 'pre-line',
      },
    },
  },
]);

export const actions = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: vars.spacing.sm,
      '@media': {
        [desktop]: {
          gap: vars.spacing.lg,
        },
      },
    },
  },
});

export const button = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      minWidth: 'min(100%, 6.75rem)',
      maxWidth: '100%',
      paddingBlock: `calc(${vars.spacing.xs} - 1px)`,
      paddingInline: vars.spacing.sm,
      border: `1px solid ${primitive.color.gray['500']}`,
      borderRadius: vars.radius.md,
      backgroundColor: vars.color.bg.default,
      color: vars.color.text.default,
      fontFamily: 'inherit',
      fontSize: vars.typography.body.body2.regular.size,
      fontWeight: vars.typography.body.body2.regular.weight,
      lineHeight: vars.typography.body.body2.regular.lineHeight,
      letterSpacing: vars.typography.body.body2.regular.letterSpacing,
      overflowWrap: 'anywhere',
      cursor: 'pointer',
      selectors: {
        '&:hover:not(:disabled)': {
          backgroundColor: vars.color.bg.hover,
        },
        '&:focus-visible': {
          outline: `2px solid ${vars.color.border.focus}`,
          outlineOffset: 2,
        },
        '&:disabled': {
          backgroundColor: vars.color.bg.unactive,
          borderColor: 'transparent',
          color: vars.color.text.inverse,
          cursor: 'not-allowed',
        },
        '&[data-pending="true"]': {
          fontWeight: vars.typography.body.body2.semibold.weight,
        },
      },
    },
  },
});

export const primaryButton = style([
  button,
  {
    '@layer': {
      [componentLayer]: {
        borderColor: vars.color.border.primary,
        backgroundColor: vars.color.bg.primary,
        color: vars.color.text.inverse,
        fontWeight: vars.typography.body.body2.semibold.weight,
        selectors: {
          '&:hover:not(:disabled)': {
            backgroundColor: vars.color.bg.primaryHover,
          },
        },
      },
    },
  },
]);

export const closeButton = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        '&:disabled': {
          opacity: 0.6,
          cursor: 'not-allowed',
        },
      },
    },
  },
});
