import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

import { componentLayer } from '@/styles/layers.css';

const markerSize = `calc(${vars.spacing['2xs']} + ${vars.spacing['3xs']})`;

export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'flex-end',
      gap: vars.spacing.md,
      alignSelf: 'start',
    },
  },
});

export const editor = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      marginBlockEnd: vars.spacing['2xs'],
    },
  },
});

export const percentField = style({
  '@layer': {
    [componentLayer]: {
      inlineSize: '3.3125rem',
    },
  },
});

const percentTypography = vars.typography.caption.caption1.regular;

globalStyle(`${percentField} > input`, {
  '@layer': {
    [componentLayer]: {
      fontSize: percentTypography.size,
      fontWeight: percentTypography.weight,
      lineHeight: percentTypography.lineHeight,
      letterSpacing: percentTypography.letterSpacing,
      minBlockSize: 0,
      paddingBlock: vars.spacing['3xs'],
      paddingInline: vars.spacing.xs,
      border: `1px solid ${vars.color.border.button}`,
      borderRadius: vars.radius.xs,
      boxShadow: 'none',
      textAlign: 'center',
      outline: 'none',
    },
  },
});

globalStyle(`${percentField} > input:focus-visible`, {
  '@layer': {
    [componentLayer]: { boxShadow: 'none' },
  },
});

globalStyle(`${percentField} > input:disabled`, {
  '@layer': {
    [componentLayer]: { color: vars.color.text.unactive },
  },
});

export const applyButton = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetInlineStart: 0,
      insetBlockEnd: `calc(100% + ${vars.spacing.xs})`,
      whiteSpace: 'nowrap',
    },
  },
});

export const controls = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexShrink: 0,
      flexDirection: 'column',
      justifyContent: 'space-between',
      alignItems: 'center',
      boxSizing: 'border-box',
      inlineSize: '2.375rem',
      blockSize: '14.25rem',
      paddingBlock: vars.spacing.sm,
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.default,
      boxShadow: `0 2px 6px ${vars.shadowColor.default}`,
    },
  },
});

export const zoomButton = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      insetInlineStart: '0.0625rem',
    },
  },
});

export const trackLength = 150;

export const slider = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      placeItems: 'center',
      inlineSize: '100%',
      blockSize: `${trackLength / 16}rem`,
      position: 'relative',
      insetBlockStart: '-0.0625rem',
      borderRadius: vars.radius.full,
      cursor: 'pointer',
      touchAction: 'none',
      outline: 'none',
      selectors: {
        '&[aria-disabled="true"]': { cursor: 'not-allowed' },
      },
    },
  },
});

export const rail = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      inlineSize: vars.spacing.xs,
      blockSize: '100%',
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.unselected,
      pointerEvents: 'none',
    },
  },
});

export const fill = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetBlockEnd: 0,
      insetInline: 0,
      borderRadius: vars.radius.full,
      background: `linear-gradient(to bottom, ${vars.color.gradient.top}, ${vars.color.gradient.bottom})`,
    },
  },
});

const handlePosition = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      left: '50%',
      transform: 'translate(-50%, 50%)',
      borderRadius: vars.radius.full,
    },
  },
});

export const marker = style([
  handlePosition,
  {
    '@layer': {
      [componentLayer]: {
        inlineSize: markerSize,
        blockSize: markerSize,
        backgroundColor: vars.color.border.placeholder,
        selectors: {
          '&[data-filled]': { backgroundColor: vars.color.bg.default },
        },
      },
    },
  },
]);

export const thumb = style([
  handlePosition,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        inlineSize: `calc(${vars.spacing.md} + ${vars.spacing['3xs']})`,
        blockSize: `calc(${vars.spacing.xs} + ${vars.spacing['3xs']})`,
        border: `0.075rem solid ${vars.color.icon.strong}`,
        borderRadius: vars.radius.lg,
        backgroundColor: vars.color.bg.default,
      },
    },
  },
]);
