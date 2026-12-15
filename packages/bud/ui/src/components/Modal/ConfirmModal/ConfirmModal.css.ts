import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';
import { modalPanelShadow, overlay as baseOverlay } from '../Modal/Modal.css';

const desktop = 'screen and (min-width: 48rem)';

export const overlay = style([
  baseOverlay,
  {
    '@layer': {
      [componentLayer]: {
        backgroundColor: `color-mix(in srgb, ${vars.color.text.default} 20%, transparent)`,
      },
    },
  },
]);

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
      boxShadow: modalPanelShadow,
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
        margin: vars.spacing.none,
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
          columnGap: vars.spacing.lg,
        },
      },
    },
  },
});

export const actionButton = style({
  '@layer': {
    [componentLayer]: {
      minWidth: 'min(100%, 6.75rem)',
      maxWidth: '100%',
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
    },
  },
});

export const outlineActionButton = style([
  actionButton,
  {
    '@layer': {
      [componentLayer]: {
        selectors: {
          '&:not([aria-disabled="true"]), &[aria-busy="true"]:not(:disabled)': {
            borderColor: vars.color.border.placeholder,
          },
        },
      },
    },
  },
]);

export const closeButton = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      top: vars.spacing.sm,
      right: vars.spacing.sm,
    },
  },
});
