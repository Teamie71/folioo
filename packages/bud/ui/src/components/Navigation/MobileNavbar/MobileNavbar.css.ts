import { text, vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';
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
import {
  iconHoverLiftStyle,
  iconHoverMedia,
  iconHoverTransition,
} from '../NavigationItem/Interaction/NavigationIconMotion.css';
import { overlayMotion, panelMotion } from './Interaction/MobileNavbarMotion.css';

const { color, radius, shadowColor, spacing } = vars;

const panelWidthValue = 'var(--bud-mobile-navbar-panel-width, 18.125rem)';

export const topBar = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
      inlineSize: '100%',
      blockSize: `calc(${spacing['3xl']} + ${spacing.md})`,
      paddingInline: spacing.xs,
      backgroundColor: color.bg.default,
      fontFamily: `${vars.typography.font.default}, sans-serif`,
    },
  },
});

export const topBarDivider = style({
  '@layer': {
    [componentLayer]: {
      borderBottom: `1px solid ${color.border.divider}`,
    },
  },
});

export const topBarLeft = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      minInlineSize: 0,
      flex: '1 1 auto',
    },
  },
});

export const homeBrandLink = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        blockSize: spacing['3xl'],
        paddingInlineStart: spacing.xs,
        borderRadius: radius.xs,
        textDecoration: 'none',
        flexShrink: 0,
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

export const homeLogo = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      blockSize: spacing.xl,
      inlineSize: 'auto',
    },
  },
});

export const pageTitle = style([
  text.body.body1.semibold,
  {
    '@layer': {
      [componentLayer]: {
        margin: 0,
        color: color.text.default,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
    },
  },
]);

export const iconActionButton = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxSizing: 'border-box',
        margin: 0,
        padding: 0,
        inlineSize: spacing['3xl'],
        blockSize: spacing['3xl'],
        border: 'none',
        borderRadius: radius.sm,
        backgroundColor: 'transparent',
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
        transition: `background-color ${hoverTiming}, ${pressTransition}`,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: `calc(${spacing['3xs']} * -1)`,
          },
          [`&[${pressedAttribute}]`]: {
            backgroundColor: color.bg.pressed,
          },
        },
        '@media': {
          '(hover: hover)': {
            selectors: {
              '&:hover': {
                backgroundColor: color.bg.hover,
              },
            },
          },
          '(hover: hover) and (pointer: fine)': {
            selectors: {
              '&:active': {
                backgroundColor: color.bg.pressed,
              },
            },
          },
        },
      },
    },
  },
]);

globalStyle(`${iconActionButton} > svg`, {
  '@layer': {
    [componentLayer]: {
      inlineSize: spacing.xl,
      blockSize: spacing.xl,
      transformOrigin: 'center',
      transition: iconHoverTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${iconActionButton}:hover > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

export const overlay = style([
  overlayMotion,
  {
    '@layer': {
      [componentLayer]: {
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        backgroundColor: shadowColor.overlay,
      },
    },
  },
]);

export const panel = style([
  panelMotion,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        position: 'fixed',
        insetBlock: 0,
        insetInlineEnd: 0,
        zIndex: 110,
        display: 'flex',
        flexDirection: 'column',
        inlineSize: panelWidthValue,
        maxInlineSize: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehavior: 'contain',
        backgroundColor: color.bg.default,
        fontFamily: `${vars.typography.font.default}, sans-serif`,
        outline: 'none',
      },
    },
  },
]);

export const panelHeader = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBlock: spacing.lg,
      paddingInline: spacing.md,
      flexShrink: 0,
    },
  },
});

export const panelBrandLink = style([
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

export const panelLogo = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      blockSize: `calc(${spacing.xl} + ${spacing['2xs']})`,
      inlineSize: 'auto',
    },
  },
});

export const panelCloseButton = style([
  iconActionButton,
  {
    '@layer': {
      [componentLayer]: {
        marginBlock: `calc((${spacing['3xl']} - (${spacing.xl} + ${spacing['2xs']})) / -2)`,
        marginInlineEnd: `calc(${spacing.xs} * -1)`,
      },
    },
  },
]);

export const menu = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      paddingInline: spacing.md,
    },
  },
});

export const menuGroup = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: spacing['2xs'],
    },
  },
});

export const divider = style({
  '@layer': {
    [componentLayer]: {
      border: 0,
      borderTop: `1px solid ${color.border.divider}`,
      marginBlock: spacing.xs,
      marginInline: spacing['2xs'],
    },
  },
});

export const accountArea = style({
  '@layer': {
    [componentLayer]: {
      paddingInline: spacing.lg,
      paddingTop: spacing.xs,
      paddingBottom: spacing.lg,
    },
  },
});

export const accountTrigger = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: spacing['2xs'],
      inlineSize: '100%',
      margin: 0,
      padding: 0,
      border: 'none',
      borderRadius: radius.xs,
      backgroundColor: 'transparent',
      textAlign: 'left',
      textDecoration: 'none',
      cursor: 'pointer',
      WebkitTapHighlightColor: 'transparent',
      selectors: {
        '&:focus-visible': {
          outline: `1.5px solid ${color.border.focus}`,
          outlineOffset: spacing['3xs'],
        },
      },
    },
  },
});

const accountTriggerPress = style({
  '@layer': {
    [componentLayer]: {
      ...pressRest,
      transition: pressTransition,
      '@media': {
        [pressMedia.touch]: {
          selectors: { [`${accountTrigger}[${pressedAttribute}] &`]: pressedStyle },
        },
        [pressMedia.pointer]: {
          selectors: { [`${accountTrigger}:active &`]: pressedStyle },
        },
      },
    },
  },
});

export const accountHeadingRow = style([
  accountTriggerPress,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'center',
        gap: spacing['2xs'],
        maxInlineSize: '100%',
      },
    },
  },
]);

export const accountName = style([
  text.body.body2.bold,
  {
    '@layer': {
      [componentLayer]: {
        color: color.text.default,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
    },
  },
]);

export const accountSuffix = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        // 이름과는 8px, 화살표와는 4px 떨어진다.
        marginInlineStart: spacing['2xs'],
        color: color.text.default,
        flexShrink: 0,
        whiteSpace: 'nowrap',
      },
    },
  },
]);

export const accountChevron = style({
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
});

globalStyle(`${accountChevron} > svg`, {
  '@layer': {
    [componentLayer]: {
      transition: iconHoverTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${accountTrigger}:hover ${accountChevron} > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: {
          transform: `translateX(${spacing['3xs']})`,
        },
      },
    },
  },
});

export const accountMetaRow = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      gap: spacing.xs,
      maxInlineSize: '100%',
    },
  },
});

export const socialBadgeSlot = style({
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
});

export const socialBadgeFallback = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      inlineSize: spacing.lg,
      blockSize: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: color.bg.unselected,
    },
  },
});

export const accountSubtext = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        color: color.text.secondary,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
    },
  },
]);

export const logoutArea = style({
  '@layer': {
    [componentLayer]: {
      marginTop: 'auto',
      paddingTop: spacing.md,
      paddingInline: spacing.lg,
      paddingBottom: `max(${spacing.xl}, env(safe-area-inset-bottom))`,
      flexShrink: 0,
    },
  },
});

export const logoutButton = style([
  text.body.body2.regular,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        minBlockSize: spacing['3xl'],
        margin: 0,
        padding: 0,
        border: 'none',
        borderRadius: radius.xs,
        backgroundColor: 'transparent',
        color: color.text.default,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        WebkitTapHighlightColor: 'transparent',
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

export const logoutContent = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: spacing.xs,
      ...pressRest,
      transition: pressTransition,
      '@media': {
        [pressMedia.touch]: {
          selectors: { [`${logoutButton}[${pressedAttribute}] &`]: pressedStyle },
        },
        [pressMedia.pointer]: {
          selectors: { [`${logoutButton}:active &`]: pressedStyle },
        },
      },
    },
  },
});

globalStyle(`${logoutContent} > svg`, {
  '@layer': {
    [componentLayer]: {
      transformOrigin: 'center',
      transition: iconHoverTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${logoutButton}:hover ${logoutContent} > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

export const srOnly = style({
  position: 'absolute',
  inlineSize: 1,
  blockSize: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: 0,
});
