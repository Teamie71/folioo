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
  labelHoverLiftStyle,
} from '../NavigationItem/Interaction/NavigationIconMotion.css';
import {
  brandIconFade,
  collapsedMenuMotion,
  collapsedWidthValue,
  expandedWidthValue,
  foldingDivider,
  foldingMenu,
  foldingMenuGroup,
  revealPart,
  sidebarWidthTransition,
  symbolUnfolded,
  wordmarkOnly,
} from './Interaction/SidebarMotion.css';

const { color, radius, shadowColor, spacing } = vars;

// TODO(bud-shadow): 펼친 사이드바 그림자 (Figma shadow/dropdown 0 6 20 -2 #000 15%)
const dropdownShadow = `0 6px 20px -2px ${shadowColor.default}`;

export const root = style([
  sidebarWidthTransition,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        blockSize: '100%',
        overflow: 'hidden',
        backgroundColor: color.bg.default,
        fontFamily: `${vars.typography.font.default}, sans-serif`,
      },
    },
  },
]);

export const collapsed = style({
  '@layer': {
    [componentLayer]: {
      inlineSize: spacing['4xl'],
      borderRight: `1px solid ${color.border.divider}`,
      boxShadow: 'none',
      cursor: 'var(--bud-sidebar-expand-cursor, e-resize)',
    },
  },
});

export const expanded = style({
  '@layer': {
    [componentLayer]: {
      inlineSize: expandedWidthValue,
      borderRight: '1px solid transparent',
      boxShadow: dropdownShadow,
    },
  },
});

export const scrollArea = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 auto',
      minBlockSize: 0,
      overflowY: 'auto',
      overflowX: 'hidden',
    },
  },
});

export const expandedInner = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 auto',
      minInlineSize: expandedWidthValue,
      inlineSize: '100%',
    },
  },
});

export const collapsedInner = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      flex: '1 1 auto',
      // 오른쪽 테두리까지 포함한 폭에서 가운데를 맞춘다.
      inlineSize: collapsedWidthValue,
    },
  },
});

export const brandAreaExpanded = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: spacing.lg,
      paddingBottom: spacing.lg,
      paddingInline: spacing.md,
      flexShrink: 0,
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

export const brandLogo = style([
  revealPart,
  wordmarkOnly,
  {
    '@layer': {
      [componentLayer]: {
        display: 'block',
        blockSize: `calc(${spacing.xl} + ${spacing['2xs']})`,
        inlineSize: 'auto',
      },
    },
  },
]);

// 버튼에 직접 걸면 눌림·Hover 전환을 덮어쓰므로 버튼을 감싼 요소에 건다.
export const collapseTriggerReveal = style([
  revealPart,
  { '@layer': { [componentLayer]: { display: 'inline-flex', flexShrink: 0 } } },
]);

export const collapseTrigger = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        '&&:focus-visible': {
          outline: `1.5px solid ${color.border.focus}`,
          outlineOffset: spacing['3xs'],
        },
      },
    },
  },
});

globalStyle(`${collapseTrigger} svg`, {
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

globalStyle(`${collapseTrigger}:hover svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

export const brandAreaCollapsed = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      justifyContent: 'center',
      paddingTop: spacing.lg,
      paddingBottom: spacing.lg,
      inlineSize: '100%',
      flexShrink: 0,
    },
  },
});

export const expandTrigger = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        margin: 0,
        padding: spacing['2xs'],
        inlineSize: spacing['2xl'],
        blockSize: spacing['2xl'],
        border: 'none',
        borderRadius: radius.sm,
        backgroundColor: 'transparent',
        color: color.icon.default,
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
        transition: `background-color ${hoverTiming}, color ${hoverTiming}, ${pressTransition}`,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: spacing['3xs'],
            backgroundColor: color.bg.hover,
            color: color.icon.defaultHover,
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
                color: color.icon.defaultHover,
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

export const brandSymbolLayer = style([
  brandIconFade,
  {
    '@layer': {
      [componentLayer]: {
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        opacity: 1,
        selectors: {
          [`${symbolUnfolded} ${expandTrigger} &&`]: { opacity: 1 },
          [`${expandTrigger}:focus-visible &`]: { opacity: 0 },
        },
        '@media': {
          '(hover: hover)': {
            selectors: {
              [`${expandTrigger}:hover &`]: { opacity: 0 },
            },
          },
        },
      },
    },
  },
]);

export const brandToggleLayer = style([
  brandIconFade,
  {
    '@layer': {
      [componentLayer]: {
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        opacity: 0,
        selectors: {
          [`${symbolUnfolded} ${expandTrigger} &&`]: { opacity: 0 },
          [`${expandTrigger}:focus-visible &`]: { opacity: 1 },
        },
        '@media': {
          '(hover: hover)': {
            selectors: {
              [`${expandTrigger}:hover &`]: { opacity: 1 },
            },
          },
        },
      },
    },
  },
]);

globalStyle(`${brandToggleLayer} > svg`, {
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

globalStyle(`${expandTrigger}:hover ${brandToggleLayer} > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

export const menuExpanded = style([
  foldingMenu,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
        paddingInline: spacing.md,
      },
    },
  },
]);

export const menuCollapsed = style([
  collapsedMenuMotion,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        inlineSize: '100%',
      },
    },
  },
]);

globalStyle(`${menuCollapsed} a`, {
  '@layer': {
    [componentLayer]: {
      cursor: 'pointer',
    },
  },
});

export const menuGroupExpanded = style([
  foldingMenuGroup,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
        gap: spacing['2xs'],
      },
    },
  },
]);

export const menuGroupCollapsed = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: spacing['2xs'],
    },
  },
});

export const dividerExpanded = style([
  foldingDivider,
  {
    '@layer': {
      [componentLayer]: {
        border: 0,
        borderTop: `1px solid ${color.border.divider}`,
        marginBlock: spacing.xs,
        marginInline: spacing['2xs'],
      },
    },
  },
]);

export const dividerCollapsed = style({
  '@layer': {
    [componentLayer]: {
      border: 0,
      borderTop: `1px solid ${color.border.divider}`,
      marginBlock: spacing.xs,
      marginInline: spacing.xs,
      inlineSize: `calc(100% - ${spacing.xs} * 2)`,
      boxSizing: 'border-box',
    },
  },
});

export const unavailableCollapsedItem = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      placeItems: 'center',
      inlineSize: spacing['3xl'],
      blockSize: spacing['3xl'],
      borderRadius: radius.md,
      cursor: 'default',
    },
  },
});

export const accountArea = style([
  revealPart,
  {
    '@layer': {
      [componentLayer]: {
        paddingInline: spacing.lg,
        paddingTop: spacing.xs,
        paddingBottom: spacing.lg,
      },
    },
  },
]);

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

export const logoutArea = style([
  revealPart,
  {
    '@layer': {
      [componentLayer]: {
        marginTop: 'auto',
        paddingTop: spacing.md,
        paddingInline: spacing.lg,
        paddingBottom: spacing.xl,
        flexShrink: 0,
      },
    },
  },
]);

export const logoutButton = style([
  text.body.body2.regular,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.xs,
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

globalStyle(`${logoutContent} > :is(svg, span)`, {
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

globalStyle(`${logoutButton}:hover ${logoutContent} > span`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: labelHoverLiftStyle,
      },
    },
  },
});
