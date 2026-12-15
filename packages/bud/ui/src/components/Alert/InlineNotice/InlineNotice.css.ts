import { text, vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

export const root = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      gap: vars.spacing.xs,
      minWidth: 0,
      maxWidth: '100%',
      wordBreak: 'keep-all',
      overflowWrap: 'anywhere',
    },
  },
});

export const appearance = styleVariants({
  callout: [
    text.caption.caption1.regular,
    {
      '@layer': {
        [componentLayer]: {
          width: '100%',
          alignItems: 'center',
          justifyContent: 'center',
          paddingBlock: vars.spacing.xs,
          paddingInline: vars.spacing.md,
          borderRadius: vars.radius.md,
          color: vars.color.text.primary,
          textAlign: 'center',
        },
      },
    },
  ],
  text: {
    '@layer': {
      [componentLayer]: {
        alignItems: 'flex-start',
        padding: vars.spacing.none,
        color: vars.color.text.error,
      },
    },
  },
});

export const calloutSurface = styleVariants({
  default: {
    '@layer': {
      [componentLayer]: {
        backgroundColor: vars.color.bg.default,
      },
    },
  },
  secondary: {
    '@layer': {
      [componentLayer]: {
        backgroundColor: vars.color.bg.secondary,
      },
    },
  },
});

export const textSize = styleVariants({
  m: [text.body.body2.regular],
  s: [text.caption.caption1.regular],
});

export const icon = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      width: vars.spacing.md,
      height: vars.spacing.md,
    },
  },
});

export const textIconOffset = styleVariants({
  m: {
    '@layer': {
      [componentLayer]: {
        marginTop: vars.spacing['2xs'],
      },
    },
  },
  s: {
    '@layer': {
      [componentLayer]: {
        marginTop: vars.spacing['3xs'],
      },
    },
  },
});

globalStyle(`${icon} > svg`, {
  '@layer': {
    [componentLayer]: {
      display: 'block',
      width: '100%',
      height: '100%',
    },
  },
});

export const content = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      flexWrap: 'wrap',
      columnGap: vars.spacing.xs,
      rowGap: vars.spacing['2xs'],
      minWidth: 0,
    },
  },
});

export const calloutContent = style({
  '@layer': {
    [componentLayer]: {
      justifyContent: 'center',
    },
  },
});

export const message = style({
  '@layer': {
    [componentLayer]: {
      margin: vars.spacing.none,
      minWidth: 0,
    },
  },
});

export const action = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
    },
  },
});
