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
      width: '100%',
      minWidth: 0,
    },
  },
});

export const header = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: vars.spacing.xs,
      marginBottom: vars.spacing.xs,
      color: vars.color.text.default,
    },
  },
});

export const label = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        minWidth: 0,
        color: vars.color.text.default,
      },
    },
  },
]);

export const valueLabel = style([
  text.caption.caption1.semibold,
  {
    '@layer': {
      [componentLayer]: {
        flexShrink: 0,
        color: vars.color.text.default,
        fontVariantNumeric: 'tabular-nums',
      },
    },
  },
]);

export const continuousTrack = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      width: '100%',
      overflow: 'hidden',
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.unselected,
    },
  },
});

export const continuousSize = styleVariants({
  m: { '@layer': { [componentLayer]: { height: vars.spacing.xs } } },
  s: { '@layer': { [componentLayer]: { height: vars.spacing['2xs'] } } },
});

export const fill = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      height: '100%',
      background: gradientFill,
      transformOrigin: 'left center',
    },
  },
});

export const continuousFill = style([
  fill,
  {
    '@layer': {
      [componentLayer]: {
        borderRadius: vars.radius.full,
      },
    },
  },
]);

export const indeterminateFill = style({
  '@layer': {
    [componentLayer]: {
      width: '40%',
      height: '100%',
      borderRadius: vars.radius.full,
      background: gradientFill,
    },
  },
});

export const segmentedTrack = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      width: '100%',
      height: vars.spacing['2xs'],
      gap: vars.spacing['3xs'],
    },
  },
});

export const outerSegment = style({
  '@layer': {
    [componentLayer]: {
      flex: 1,
      minWidth: 0,
      height: '100%',
      overflow: 'hidden',
      borderRadius: vars.radius.md,
      backgroundColor: vars.color.bg.unselected,
    },
  },
});

/** 단계 내부를 문항 단위 미니 세그먼트로 등분하는 공통 트랙 (ProgressBar · Stepper 공유) */
export const subSegmentTrack = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      width: '100%',
      height: '100%',
      gap: '1px',
      backgroundColor: vars.color.bg.default,
    },
  },
});

export const subSegment = style({
  '@layer': {
    [componentLayer]: {
      flex: 1,
      minWidth: 0,
      height: '100%',
      overflow: 'hidden',
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.unselected,
    },
  },
});

export const subSegmentOpenEnd = style({
  '@layer': {
    [componentLayer]: {
      flex: '0 0 max(0.375rem, 6.6667%)',
    },
  },
});

export const subSegmentRemainder = style({
  '@layer': {
    [componentLayer]: {
      flex: 1,
      minWidth: 0,
      height: '100%',
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.hover,
    },
  },
});

export const segmentCaptionGrid = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gap: vars.spacing['3xs'],
      marginTop: vars.spacing['2xs'],
    },
  },
});

export const segmentCaptionItem = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'baseline',
      justifyContent: 'center',
      gap: vars.spacing['2xs'],
      whiteSpace: 'nowrap',
    },
  },
});

export const segmentStepLabel = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.primary,
      },
    },
  },
]);

export const segmentCountText = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.secondary,
        fontVariantNumeric: 'tabular-nums',
      },
    },
  },
]);
