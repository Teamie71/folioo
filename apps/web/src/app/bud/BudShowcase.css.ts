import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

const { color, radius, spacing } = vars;

const DESKTOP_BREAKPOINT = '(min-width: 1024px)';

export const shell = style({
  marginInline: 'auto',
  display: 'flex',
  inlineSize: '100%',
  maxInlineSize: '90rem',
  paddingInline: spacing.md,
  '@media': {
    '(min-width: 768px)': {
      paddingInline: spacing['2xl'],
    },
    [DESKTOP_BREAKPOINT]: {
      blockSize: '100dvh',
      overflow: 'hidden',
      gap: 0,
    },
  },
});

export const sidebar = style({
  display: 'none',
  '@media': {
    [DESKTOP_BREAKPOINT]: {
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      inlineSize: '13.5rem',
      blockSize: '100%',
      overflowY: 'auto',
      overflowX: 'hidden',
      overscrollBehavior: 'contain',
      borderRight: `1px solid ${color.border.divider}`,
      paddingBlock: spacing['3xl'],
      paddingInlineEnd: spacing.md,
      scrollbarWidth: 'thin',
    },
  },
});

export const sidebarTitle = style([
  text.header.h5,
  {
    color: color.text.default,
    paddingInline: spacing.xs,
    marginBottom: spacing.lg,
    flexShrink: 0,
  },
]);

export const navList = style({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.lg,
});

export const activeIndicator = style({
  position: 'absolute',
  insetInline: 0,
  top: 0,
  borderRadius: radius.sm,
  backgroundColor: color.bg.secondary,
  pointerEvents: 'none',
  opacity: 0,
  zIndex: 0,
  transition:
    'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), height 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease-out',
  selectors: {
    '&::before': {
      content: '""',
      position: 'absolute',
      insetInlineStart: 0,
      insetBlock: spacing['2xs'],
      inlineSize: '3px',
      borderRadius: radius.full,
      backgroundColor: color.border.primary,
    },
  },
  '@media': {
    '(prefers-reduced-motion: reduce)': {
      transition: 'none',
    },
  },
});

export const activeIndicatorInstant = style({
  transition: 'none',
});

export const categoryGroup = style({
  position: 'relative',
  zIndex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: spacing['3xs'],
});

export const categoryLabel = style([
  text.caption.caption1.semibold,
  {
    color: color.text.secondary,
    paddingInline: spacing.xs,
    marginBottom: spacing['3xs'],
  },
]);

export const navLink = style([
  text.body.body2.regular,
  {
    position: 'relative',
    display: 'block',
    paddingBlock: spacing['2xs'],
    paddingInline: spacing.sm,
    borderRadius: radius.sm,
    color: color.text.default,
    textDecoration: 'none',
    transition: 'color 160ms ease-out, background-color 140ms ease-out',
    selectors: {
      '&:focus-visible': {
        outline: `1.5px solid ${color.border.focus}`,
        outlineOffset: `calc(${spacing['3xs']} * -1)`,
      },
      '&[aria-current="location"]': {
        color: color.text.selected,
        fontWeight: vars.typography.navigation.selected.weight,
      },
    },
    '@media': {
      '(hover: hover)': {
        selectors: {
          '&:not([aria-current="location"]):hover': {
            backgroundColor: color.bg.hover,
          },
        },
      },
      '(prefers-reduced-motion: reduce)': {
        transition: 'none',
      },
    },
  },
]);

export const navEmpty = style([
  text.body.body2.regular,
  {
    color: color.text.unactive,
    paddingBlock: spacing['2xs'],
    paddingInline: spacing.sm,
  },
]);

export const main = style({
  display: 'flex',
  minInlineSize: 0,
  flex: '1 1 0%',
  flexDirection: 'column',
  gap: '3rem',
  paddingBlock: '3rem',
  '@media': {
    [DESKTOP_BREAKPOINT]: {
      blockSize: '100%',
      overflowY: 'auto',
      overflowX: 'hidden',
      overscrollBehavior: 'contain',
      paddingInlineStart: '3rem',
      paddingInlineEnd: spacing.xs,
    },
  },
});
