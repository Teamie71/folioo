import { primitive, text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

export const heights = {
  initial: '52dvh',
  expanded: '90dvh',
} as const;

const focus = {
  outline: `2px solid ${vars.color.border.focus}`,
  outlineOffset: 2,
};

export const overlay = style({
  '@layer': {
    [componentLayer]: {
      position: 'fixed',
      inset: 0,
      zIndex: 100,
    },
  },
});

export const dims = styleVariants({
  reward: { '@layer': { [componentLayer]: { backgroundColor: 'rgb(0 0 0 / 50%)' } } },
  agent: { '@layer': { [componentLayer]: { backgroundColor: vars.shadowColor.overlay } } },
});

export const panel = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetInline: 0,
      bottom: 0,
      display: 'flex',
      flexDirection: 'column',
      boxSizing: 'border-box',
      maxHeight: '100dvh',
      overflow: 'hidden',
      borderStartStartRadius: vars.radius['2xl'],
      borderStartEndRadius: vars.radius['2xl'],
      color: vars.color.text.default,
      boxShadow: `0 calc(0px - ${vars.spacing.xs}) ${vars.spacing['3xl']} ${vars.shadowColor.overlay}`,
      transition: 'height 200ms ease-out, transform 200ms ease-out',
      selectors: {
        '&[data-dragging="true"]': { transition: 'none' },
      },
      '@media': {
        '(prefers-reduced-motion: reduce)': { transition: 'none' },
      },
    },
  },
});

export const surfaces = styleVariants({
  reward: { '@layer': { [componentLayer]: { backgroundColor: vars.color.bg.default } } },
  agent: { '@layer': { [componentLayer]: { backgroundColor: vars.color.bg.subtle } } },
});

export const header = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      flexShrink: 0,
      height: '3.5rem',
    },
  },
});

export const handleArea = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      justifyContent: 'center',
      boxSizing: 'border-box',
      width: '100%',
      padding: `${vars.spacing.md} 0 ${vars.spacing.xs}`,
      border: 0,
      background: 'transparent',
      touchAction: 'none',
      cursor: 'grab',
      selectors: {
        '&:active': { cursor: 'grabbing' },
        '&:focus-visible': { ...focus, outlineOffset: -2 },
      },
    },
  },
});

export const handle = style({
  '@layer': {
    [componentLayer]: {
      width: vars.spacing['4xl'],
      height: vars.spacing['2xs'],
      borderRadius: vars.radius.md,
      backgroundColor: vars.color.border.button,
    },
  },
});

export const closeButton = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      top: vars.spacing.md,
      right: vars.spacing.md,
      display: 'grid',
      placeItems: 'center',
      width: vars.spacing.xl,
      height: vars.spacing.xl,
      padding: 0,
      border: 0,
      borderRadius: vars.radius.xs,
      background: 'transparent',
      color: vars.color.icon.strong,
      cursor: 'pointer',
      selectors: { '&:focus-visible': focus },
    },
  },
});

const title = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      whiteSpace: 'pre-line',
      overflowWrap: 'anywhere',
    },
  },
});

export const agentTitle = style([text.caption.caption1.bold, title]);

const scrollArea = style({
  '@layer': {
    [componentLayer]: {
      minHeight: 0,
      overflowY: 'auto',
      overscrollBehaviorY: 'contain',
      selectors: { '&:focus-visible': { ...focus, outlineOffset: -2 } },
    },
  },
});

export const rewardBody = style([
  scrollArea,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: vars.spacing.xl,
        paddingInline: vars.spacing.xl,
        textAlign: 'center',
      },
    },
  },
]);

export const rewardHeading = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      flexShrink: 0,
      gap: vars.spacing.xl,
    },
  },
});

export const rewardTitle = style([text.header.h5, title]);

export const rewardCopy = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      gap: vars.spacing['2xs'],
    },
  },
});

export const rewardMessage = style([text.caption.caption1.regular, title]);
export const validity = style([
  text.caption.caption2,
  title,
  { '@layer': { [componentLayer]: { color: vars.color.text.secondary } } },
]);

const footer = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
      paddingInline: vars.spacing.md,
    },
  },
});

export const rewardFooter = style([
  footer,
  {
    '@layer': {
      [componentLayer]: {
        paddingBlockStart: vars.spacing.xl,
        paddingBlockEnd: `calc(${vars.spacing.xl} + env(safe-area-inset-bottom, 0px))`,
      },
    },
  },
]);

export const rewardAction = style([
  text.body.body2.bold,
  {
    '@layer': {
      [componentLayer]: {
        width: '100%',
        padding: `${vars.spacing.sm} ${vars.spacing.md}`,
        border: 0,
        borderRadius: vars.radius.lg,
        backgroundColor: vars.color.bg.primary,
        color: vars.color.text.inverse,
        overflowWrap: 'anywhere',
        cursor: 'pointer',
        selectors: {
          '&:hover': { backgroundColor: vars.color.bg.primaryHover },
          '&:focus-visible': focus,
        },
      },
    },
  },
]);

export const preparingBody = style([
  scrollArea,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flex: '1 1 auto',
        padding: `${vars.spacing.md} ${vars.spacing.xl} calc(${vars.spacing.md} + env(safe-area-inset-bottom, 0px))`,
        textAlign: 'center',
      },
    },
  },
]);

export const preparingMessage = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xl,
      margin: 'auto',
    },
  },
});

export const preparingTitle = style([text.body.body1.semibold, title]);
export const preparingDescription = style([text.body.body2.regular, title]);
export const feedbackLink = style({
  '@layer': {
    [componentLayer]: {
      color: vars.color.text.link,
      textDecoration: 'underline',
      selectors: { '&:focus-visible': focus },
    },
  },
});

export const chatBody = style([
  scrollArea,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flex: '1 1 auto',
        flexDirection: 'column',
        gap: vars.spacing.md,
        padding: vars.spacing.md,
      },
    },
  },
]);

const chatMessage = style([
  text.body.body2.regular,
  title,
  { '@layer': { [componentLayer]: { flexShrink: 0, maxWidth: '100%' } } },
]);

export const assistantMessage = style([chatMessage]);
export const userMessage = style([
  chatMessage,
  {
    '@layer': {
      [componentLayer]: {
        alignSelf: 'flex-end',
        padding: `${vars.spacing['2xs']} ${vars.spacing.sm}`,
        borderRadius: vars.radius.md,
        borderEndEndRadius: vars.radius.xs,
        backgroundColor: vars.color.bg.default,
      },
    },
  },
]);

export const chatFooter = style([
  footer,
  {
    '@layer': {
      [componentLayer]: {
        paddingBlockEnd: `calc(${vars.spacing.xs} + env(safe-area-inset-bottom, 0px))`,
      },
    },
  },
]);

export const composer = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      gap: vars.spacing['2xs'],
      boxSizing: 'border-box',
      minHeight: primitive.number['48'],
      padding: `${vars.spacing.xs} ${vars.spacing.xs} ${vars.spacing.xs} ${vars.spacing.xl}`,
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.default,
      boxShadow: `0 1px 4px ${vars.shadowColor.chatOut}, inset 0 2px 4px ${vars.shadowColor.chatInner}`,
    },
  },
});

export const input = style([
  text.body.body2.regular,
  {
    '@layer': {
      [componentLayer]: {
        flex: '1 1 auto',
        minWidth: 0,
        padding: 0,
        border: 0,
        borderRadius: vars.radius.xs,
        background: 'transparent',
        color: vars.color.text.default,
        selectors: {
          '&::placeholder': { color: vars.color.text.placeholder },
          '&:focus-visible': focus,
        },
      },
    },
  },
]);

const chatButton = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      placeItems: 'center',
      flexShrink: 0,
      padding: 0,
      border: 0,
      borderRadius: vars.radius.full,
      background: 'transparent',
      cursor: 'pointer',
      selectors: {
        '&:disabled': { cursor: 'default' },
        '&:focus-visible': focus,
      },
    },
  },
});

export const attach = style([
  chatButton,
  {
    '@layer': {
      [componentLayer]: {
        width: primitive.number['28'],
        height: primitive.number['28'],
        color: vars.color.icon.default,
      },
    },
  },
]);

export const send = style([
  chatButton,
  {
    '@layer': {
      [componentLayer]: {
        width: vars.spacing['2xl'],
        height: vars.spacing['2xl'],
        backgroundColor: vars.color.bg.primary,
        color: vars.color.icon.inverse,
      },
    },
  },
]);
