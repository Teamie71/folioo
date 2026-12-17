import { text, vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

import { pressRest, pressTransition, pressedStyle } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

export const root = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'block',
      width: '100%',
      overflow: 'hidden',
      boxSizing: 'border-box',
      backgroundColor: vars.color.bg.default,
    },
  },
});

export const frame = styleVariants({
  plain: {
    '@layer': {
      [componentLayer]: {
        borderRadius: vars.radius.none,
      },
    },
  },
  rounded: {
    '@layer': {
      [componentLayer]: {
        borderRadius: vars.radius.lg,
      },
    },
  },
  outlined: {
    '@layer': {
      [componentLayer]: {
        borderRadius: vars.radius.none,
        border: `1px solid ${vars.color.border.divider}`,
      },
    },
  },
});

export const media = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      width: '100%',
      height: '100%',
      outline: 'none',
    },
  },
});

globalStyle(`${media}::-webkit-media-controls, ${media}::-webkit-media-controls-enclosure`, {
  '@layer': {
    [componentLayer]: {
      display: 'none',
    },
  },
});

export const fit = styleVariants({
  cover: {
    '@layer': {
      [componentLayer]: {
        objectFit: 'cover',
      },
    },
  },
  contain: {
    '@layer': {
      [componentLayer]: {
        objectFit: 'contain',
      },
    },
  },
});

export const staticOverlay = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: 0,
      zIndex: 1,
      display: 'block',
      width: '100%',
      height: '100%',
      backgroundColor: vars.color.bg.default,
    },
  },
});

export const fallbackBox = style([
  text.body.body2.semibold,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        width: '100%',
        height: '100%',
        padding: vars.spacing.md,
        backgroundColor: vars.color.bg.skeleton,
        color: vars.color.text.default,
        textAlign: 'center',
        wordBreak: 'keep-all',
      },
    },
  },
]);

export const controlSurface = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: 0,
      zIndex: 2,
      display: 'grid',
      placeItems: 'center',
      width: '100%',
      height: '100%',
      padding: vars.spacing.none,
      border: 0,
      backgroundColor: 'transparent',
      cursor: 'default',
      outline: 'none',
      WebkitTapHighlightColor: 'transparent',
    },
  },
});

export const controlAnchor = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: vars.spacing['3xl'],
      height: vars.spacing['3xl'],
    },
  },
});

export const controlBadge = style({
  '@layer': {
    [componentLayer]: {
      ...pressRest,
      position: 'relative',
      zIndex: 1,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxSizing: 'border-box',
      width: vars.spacing['3xl'],
      height: vars.spacing['3xl'],
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.default,
      color: vars.color.icon.default,
      opacity: 0,
      transition: `opacity 160ms ease-out, background-color 120ms ease-out, color 120ms ease-out, ${pressTransition}`,
      selectors: {
        '&[data-visible="true"]': {
          opacity: 1,
        },
        '&[data-pressed="true"]': {
          backgroundColor: vars.color.bg.hover,
          color: vars.color.icon.strong,
        },
        '&[data-transitioning="true"]': {
          opacity: 1,
          backgroundColor: vars.color.bg.hover,
          color: vars.color.icon.strong,
        },
      },
      '@media': {
        '(hover: hover)': {
          selectors: {
            '&:hover': {
              backgroundColor: vars.color.bg.hover,
              color: vars.color.icon.defaultHover,
            },
            '&[data-pressed="true"]:hover': {
              backgroundColor: vars.color.bg.hover,
              color: vars.color.icon.strong,
            },
            '&[data-transitioning="true"]:hover': {
              backgroundColor: vars.color.bg.hover,
              color: vars.color.icon.strong,
            },
          },
        },
        '(prefers-reduced-motion: no-preference)': {
          selectors: {
            '&[data-pressed="true"]': pressedStyle,
          },
        },
      },
    },
  },
});

globalStyle(`${controlSurface}:focus-visible ${controlBadge}`, {
  '@layer': {
    [componentLayer]: {
      opacity: 1,
      outline: `2px solid ${vars.color.border.focus}`,
      outlineOffset: vars.spacing['3xs'],
    },
  },
});

export const controlIcon = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: vars.spacing.xl,
      height: vars.spacing.xl,
      pointerEvents: 'none',
    },
  },
});
