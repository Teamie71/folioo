import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { hoverTiming } from '../../../interactions/Hover/Hover.css';
import {
  pressable,
  pressedAttribute,
  pressedStyle,
  pressMedia,
  pressRest,
  pressTransition,
} from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

const { color, radius, spacing, typography } = vars;

export const root = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      width: '100%',
      backgroundColor: color.bg.default,
    },
  },
});

export const bar = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xl,
      width: '100%',
      paddingBlock: spacing.lg,
    },
  },
});

export const leftGroup = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      gap: spacing['4xl'],
      minInlineSize: 0,
    },
  },
});

export const brandLink = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        flexShrink: 0,
        borderRadius: radius.xs,
        textDecoration: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: pressTransition,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: spacing['3xs'],
          },
        },
      },
    },
  },
]);

export const brandLogo = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      blockSize: spacing['2xl'],
      inlineSize: 'auto',
    },
  },
});

export const primaryNav = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      gap: spacing['4xl'],
      minInlineSize: 0,
    },
  },
});

export const utilityArea = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      gap: spacing['3xl'],
      flexShrink: 0,
    },
  },
});

export const loginButton = style([
  pressable,
  text.body.body2.bold,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: 0,
        border: 'none',
        padding: `${spacing.xs} ${spacing.xl}`,
        borderRadius: radius.full,
        backgroundColor: color.bg.primary,
        color: color.text.inverse,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: `background-color ${hoverTiming}, ${pressTransition}`,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: spacing['3xs'],
          },
          [`&[${pressedAttribute}]`]: {
            backgroundColor: color.bg.primaryPressed,
          },
        },
        '@media': {
          '(hover: hover)': {
            selectors: {
              '&:hover': { backgroundColor: color.bg.primaryHover },
            },
          },
          '(hover: hover) and (pointer: fine)': {
            selectors: {
              '&:active': { backgroundColor: color.bg.primaryPressed },
            },
          },
        },
      },
    },
  },
]);

export const restoringPlaceholder = style({
  '@layer': {
    [componentLayer]: {
      visibility: 'hidden',
      pointerEvents: 'none',
      userSelect: 'none',
    },
  },
});

export const accountButton = style([
  text.navigation.default,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing['2xs'],
        margin: 0,
        paddingBlock: spacing.xs,
        paddingInline: 0,
        border: 'none',
        borderRadius: radius.xs,
        backgroundColor: 'transparent',
        color: color.text.default,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: `color ${hoverTiming}, font-weight ${hoverTiming}`,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: spacing['3xs'],
          },
          '&[aria-expanded="true"]': {
            color: color.text.selected,
            fontWeight: typography.navigation.selected.weight,
          },
        },
        '@media': {
          '(hover: hover)': {
            selectors: {
              '&:hover': { fontWeight: typography.navigation.selected.weight },
            },
          },
        },
      },
    },
  },
]);

const accountPressArtwork = style({
  '@layer': {
    [componentLayer]: {
      ...pressRest,
      transition: pressTransition,
      '@media': {
        [pressMedia.touch]: {
          selectors: { [`${accountButton}[${pressedAttribute}] &`]: pressedStyle },
        },
        [pressMedia.pointer]: {
          selectors: { [`${accountButton}:active &`]: pressedStyle },
        },
      },
    },
  },
});

export const accountIcon = style([
  accountPressArtwork,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        inlineSize: spacing.lg,
        blockSize: spacing.lg,
        flexShrink: 0,
      },
    },
  },
]);

export const accountLabelGroup = style({
  display: 'inline-grid',
});

const accountLabelSlot = style({ gridArea: '1 / 1' });

// Hover·열림 시 굵기 변화로 옆 요소가 밀리지 않도록 굵은 라벨 너비를 미리 확보한다.
export const accountLabelReserve = style([
  accountLabelSlot,
  { visibility: 'hidden', fontWeight: typography.navigation.selected.weight },
]);

export const accountLabel = style([accountLabelSlot, accountPressArtwork]);
