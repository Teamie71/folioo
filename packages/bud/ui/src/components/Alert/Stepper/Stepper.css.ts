import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const gradientFill = `linear-gradient(to bottom, ${vars.color.gradient.top}, ${vars.color.gradient.bottom})`;

export const root = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.sm,
      width: '100%',
      minWidth: 0,
    },
  },
});

/** 확정 시안 8px (spacing.xs) · radius-2xl 트랙 */
export const track = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      width: '100%',
      height: vars.spacing.xs,
      overflow: 'hidden',
      borderRadius: vars.radius['2xl'],
      backgroundColor: vars.color.bg.unselected,
    },
  },
});

export const continuousFill = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      height: '100%',
      borderRadius: vars.radius['2xl'],
      background: gradientFill,
      transformOrigin: 'left center',
    },
  },
});

export const trackSlot = style({
  '@layer': {
    [componentLayer]: {
      flex: 1,
      minWidth: 0,
      height: '100%',
    },
  },
});

export const trackSlotFilled = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      height: '100%',
      background: gradientFill,
    },
  },
});

export const list = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      columnGap: vars.spacing.sm,
      rowGap: vars.spacing.xs,
      margin: vars.spacing.none,
      padding: vars.spacing.none,
      listStyle: 'none',
      width: '100%',
    },
  },
});

export const stepItem = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: vars.spacing.xs,
      minWidth: 0,
    },
  },
});

const indicatorBase = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: vars.spacing.lg,
  height: vars.spacing.lg,
  marginTop: vars.spacing['3xs'],
  borderRadius: vars.radius.full,
  color: vars.color.text.inverse,
  fontVariantNumeric: 'tabular-nums',
} as const;

export const indicator = styleVariants({
  active: [
    text.caption.caption1.bold,
    {
      '@layer': {
        [componentLayer]: {
          ...indicatorBase,
          backgroundColor: vars.color.bg.primary,
        },
      },
    },
  ],
  upcoming: [
    text.caption.caption1.bold,
    {
      '@layer': {
        [componentLayer]: {
          ...indicatorBase,
          backgroundColor: vars.color.bg.unactive,
        },
      },
    },
  ],
});

export const labelGroup = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: vars.spacing.xs,
      rowGap: vars.spacing['3xs'],
      minWidth: 0,
    },
  },
});

const labelBase = {
  minWidth: 0,
  wordBreak: 'keep-all',
  overflowWrap: 'anywhere',
} as const;

export const label = styleVariants({
  active: [
    text.body.body2.bold,
    {
      '@layer': {
        [componentLayer]: {
          ...labelBase,
          color: vars.color.text.selected,
        },
      },
    },
  ],
  upcoming: [
    text.body.body2.regular,
    {
      '@layer': {
        [componentLayer]: {
          ...labelBase,
          color: vars.color.text.unactive,
        },
      },
    },
  ],
});

export const countText = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.secondary,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      },
    },
  },
]);
