import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { color, radius, spacing } = vars;

export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: spacing.md,
      minWidth: 0,
      color: color.text.default,
      overflowWrap: 'anywhere',
    },
  },
});

export const bubbleRoot = style({
  '@layer': {
    [componentLayer]: {
      width: 'fit-content',
      maxWidth: '20rem',
      gap: spacing['2xs'],
      alignItems: 'flex-end',
    },
  },
});

export const footer = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: spacing['2xs'],
        color: color.text.default,
      },
    },
  },
]);

export const title = text.header.h5;
export const heading = text.body.body2.semibold;

const panel = style({
  '@layer': {
    [componentLayer]: {
      minWidth: 0,
      backgroundColor: color.bg.default,
    },
  },
});

const outline = style([
  panel,
  {
    '@layer': {
      [componentLayer]: {
        boxShadow: `inset 0 0 0 1px ${color.border.placeholder}`,
      },
    },
  },
]);

export const surface = styleVariants({
  default: [outline, { '@layer': { [componentLayer]: { borderRadius: radius['2xl'] } } }],
  compact: [outline, { '@layer': { [componentLayer]: { borderRadius: radius.md } } }],
  elevated: [
    panel,
    {
      '@layer': {
        [componentLayer]: {
          borderRadius: radius.lg,
          boxShadow: `0 2px 8px ${vars.shadowColor.default}`,
        },
      },
    },
  ],
  bubble: [
    panel,
    {
      '@layer': {
        [componentLayer]: {
          width: 'fit-content',
          maxWidth: '100%',
          borderRadius: `${radius.md} ${radius.md} ${radius.xs} ${radius.md}`,
        },
      },
    },
  ],
  inset: [
    panel,
    {
      '@layer': {
        [componentLayer]: {
          borderRadius: radius['2xl'],
          boxShadow: `0 1px 4px ${vars.shadowColor.default}, inset 0 2px 4px ${vars.shadowColor.chatInner}`,
        },
      },
    },
  ],
});

export const content = styleVariants({
  default: { '@layer': { [componentLayer]: { padding: `${spacing.lg} ${spacing.xl}` } } },
  compact: { '@layer': { [componentLayer]: { padding: `${spacing.sm} ${spacing.lg}` } } },
  heading: { '@layer': { [componentLayer]: { padding: spacing.md } } },
  bubble: { '@layer': { [componentLayer]: { padding: `${spacing['2xs']} ${spacing.sm}` } } },
  inset: { '@layer': { [componentLayer]: { padding: `${spacing.md} ${spacing.lg}` } } },
});

export const withHeading = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: spacing['2xs'],
    },
  },
});

export const insetWithHeading = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: spacing['3xs'],
    },
  },
});

export const body = styleVariants({
  default: [text.textfield, { '@layer': { [componentLayer]: { whiteSpace: 'pre-line' } } }],
  compact: [text.body.body2.regular, {}],
  bubble: [text.body.body2.regular, { '@layer': { [componentLayer]: { whiteSpace: 'pre-line' } } }],
  description: [text.caption.caption1.regular, {}],
  insetDescription: [
    text.caption.caption1.regular,
    { '@layer': { [componentLayer]: { color: color.text.secondary } } },
  ],
});
