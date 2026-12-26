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
});

export const content = styleVariants({
  default: { '@layer': { [componentLayer]: { padding: `${spacing.lg} ${spacing.xl}` } } },
  compact: { '@layer': { [componentLayer]: { padding: `${spacing.sm} ${spacing.lg}` } } },
  heading: { '@layer': { [componentLayer]: { padding: spacing.md } } },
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

export const body = styleVariants({
  default: [text.textfield, { '@layer': { [componentLayer]: { whiteSpace: 'pre-line' } } }],
  compact: [text.body.body2.regular, {}],
  description: [text.caption.caption1.regular, {}],
});
