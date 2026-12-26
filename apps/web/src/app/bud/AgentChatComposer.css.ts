import { text, vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

import { componentLayer } from '@/styles/layers.css';

const agentShadow = `0 1px 4px ${vars.shadowColor.default}, inset 0 2px 4px ${vars.shadowColor.chatInner}`;
const attachmentButtonSize = `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`;
const sendButtonSize = vars.spacing['2xl'];
const actionGap = vars.spacing.xs;
const maxComposerHeight = '12.75rem';
const expandedBlockEnd = `calc(${sendButtonSize} + ${vars.spacing.md})`;
const actionsWidth = `calc(${attachmentButtonSize} + ${actionGap} + ${sendButtonSize})`;

export const composerMotion = {
  duration: 220,
  easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
};

export const composer = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      contain: 'layout',
      overflow: 'clip',
      borderRadius: vars.radius['2xl'],
      backgroundColor: vars.color.bg.default,
      boxShadow: agentShadow,
      transition: `height ${composerMotion.duration}ms ${composerMotion.easing}`,
      '@media': {
        '(prefers-reduced-motion: reduce)': { transition: 'none' },
      },
    },
  },
});

export const content = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'grid',
      gridTemplateColumns: `minmax(0, 1fr) ${actionsWidth}`,
      alignItems: 'center',
      boxSizing: 'border-box',
      minInlineSize: 0,
      minBlockSize: '3rem',
      maxBlockSize: maxComposerHeight,
      paddingBlock: vars.spacing.xs,
      paddingInlineEnd: vars.spacing.sm,
      selectors: {
        '&[data-expanded]': {
          paddingBlockStart: vars.spacing.md,
          paddingBlockEnd: expandedBlockEnd,
        },
      },
    },
  },
});

const inset = style({
  '@layer': {
    [componentLayer]: {
      paddingInlineStart: vars.spacing.xl,
      columnGap: vars.spacing.xs,
    },
  },
});

export const layout = {
  panel: style({
    '@layer': {
      [componentLayer]: {
        paddingInlineStart: vars.spacing.md,
        columnGap: vars.spacing.md,
      },
    },
  }),
  wide: inset,
  sheet: inset,
};

const inputTypography = vars.typography.caption.caption1.regular;

const messageText = style({
  '@layer': {
    [componentLayer]: {
      fontFamily: 'inherit',
      fontSize: inputTypography.size,
      fontWeight: inputTypography.weight,
      lineHeight: '1.375rem',
      letterSpacing: inputTypography.letterSpacing,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'anywhere',
    },
  },
});

export const inputScroll = style({
  '@layer': {
    [componentLayer]: {
      gridColumn: 1,
      minBlockSize: 0,
      '@supports': {
        'not selector(::-webkit-scrollbar)': {
          scrollbarWidth: 'thin',
          scrollbarColor: `${vars.color.bg.unactive} transparent`,
        },
      },
      selectors: {
        [`${content}[data-expanded] > &`]: {
          gridColumn: '1 / -1',
          maxBlockSize: `calc(${maxComposerHeight} - ${vars.spacing.md} - ${expandedBlockEnd})`,
          overflowY: 'auto',
          paddingInlineEnd: vars.spacing.xs,
        },
        [`${inset}[data-expanded] > &`]: {
          marginInlineStart: `calc(${vars.spacing.md} - ${vars.spacing.xl})`,
        },
      },
    },
  },
});

globalStyle(`${inputScroll}::-webkit-scrollbar`, {
  '@layer': { [componentLayer]: { width: vars.spacing['2xs'] } },
});

globalStyle(`${inputScroll}::-webkit-scrollbar-thumb`, {
  '@layer': {
    [componentLayer]: {
      backgroundColor: vars.color.bg.unactive,
      borderRadius: vars.radius.full,
    },
  },
});

globalStyle(`${inputScroll}::-webkit-scrollbar-track`, {
  '@layer': { [componentLayer]: { backgroundColor: 'transparent' } },
});

globalStyle(`${inputScroll}::-webkit-scrollbar-button`, {
  '@layer': { [componentLayer]: { display: 'none' } },
});

export const input = style([
  messageText,
  {
    '@layer': {
      [componentLayer]: {
        overflow: 'hidden',
        borderRadius: vars.radius.xs,
        selectors: {
          '&:focus-visible': { outline: 'none' },
        },
      },
    },
  },
]);

export const measure = style([
  messageText,
  {
    '@layer': {
      [componentLayer]: {
        position: 'absolute',
        gridArea: '1 / 1 / 2 / 2',
        insetInline: 0,
        insetBlockStart: 0,
        visibility: 'hidden',
        pointerEvents: 'none',
      },
    },
  },
]);

export const actions = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetInlineEnd: vars.spacing.sm,
      insetBlockEnd: vars.spacing.xs,
      display: 'flex',
      alignItems: 'center',
      gap: actionGap,
    },
  },
});

export const stop = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      inlineSize: vars.spacing.sm,
      blockSize: vars.spacing.sm,
      borderRadius: vars.radius['2xs'],
      backgroundColor: 'currentColor',
    },
  },
});

export const attachment = style({
  '@layer': {
    [componentLayer]: {
      minInlineSize: 0,
      maxInlineSize: '100%',
      marginBlockEnd: vars.spacing.xs,
    },
  },
});

export const error = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        marginBlock: vars.spacing.xs,
        color: vars.color.text.error,
      },
    },
  },
]);
