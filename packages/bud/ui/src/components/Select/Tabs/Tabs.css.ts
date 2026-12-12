import { vars } from '@bud-design/tokens';
import { createContainer, createVar, style, styleVariants } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

const s = vars.spacing;
const c = vars.color;
const body = vars.typography.body.body2;
const caption = vars.typography.caption.caption1;
const underlineContainer = createContainer('underlineTabs');
const wideUnderline = `${underlineContainer} (min-width: 40rem)`;
const underlineWidth = createVar();
const easeOut = 'cubic-bezier(0.22, 1, 0.36, 1)';
const activityMotion = `180ms ${easeOut}`;
const colorTransition = 'color 200ms ease-out';
const categoryColorTransition = `${colorTransition}, background-color 200ms ease-out`;
const raisedCorners = {
  borderStartStartRadius: vars.radius.xl,
  borderStartEndRadius: vars.radius.xl,
};
const font = (token: typeof body.regular) => ({
  fontSize: token.size,
  fontWeight: token.weight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});
const focus = {
  outline: `1.5px solid ${c.border.focus}`,
  outlineOffset: `calc(-1 * ${s['3xs']})`,
};

export const root = styleVariants({
  activity: {},
  category: { '@layer': { [componentLayer]: { display: 'flex', alignItems: 'flex-start' } } },
  underline: {
    '@layer': {
      [componentLayer]: { containerType: 'inline-size', containerName: underlineContainer },
    },
  },
});

export const activityHeader = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'flex-end',
      overflowX: 'auto',
      paddingBlockStart: s.xs,
      marginBlockStart: `calc(-1 * ${s.xs})`,
    },
  },
});

export const activityGrid = style({
  '@layer': { [componentLayer]: { display: 'grid', flexShrink: 0 } },
});

export const list = styleVariants({
  activity: {
    '@layer': {
      [componentLayer]: {
        display: 'grid',
        gridTemplateColumns: 'subgrid',
        gridColumn: '1 / -1',
        gridRow: 1,
        alignItems: 'end',
        // 이전 탭이 내려가고 다음 탭이 올라오는 동안 패널 위치를 고정한다.
        minBlockSize: `calc(${body.bold.lineHeight} + 2 * ${s.md})`,
      },
    },
  },
  category: {
    '@layer': {
      [componentLayer]: { display: 'flex', flexDirection: 'column', flexShrink: 0 },
    },
  },
  underline: {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        alignItems: 'stretch',
        position: 'relative',
        vars: { [underlineWidth]: s['3xs'] },
        boxShadow: `inset 0 calc(-1 * ${underlineWidth}) 0 ${c.border.divider}`,
        '@container': {
          [wideUnderline]: {
            selectors: { '&[data-has-titles]': { vars: { [underlineWidth]: s['2xs'] } } },
          },
        },
      },
    },
  },
});

export const underlineIndicator = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetBlockEnd: 0,
      height: underlineWidth,
      backgroundColor: c.border.primary,
      pointerEvents: 'none',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          transition: `inset-inline-start 140ms ${easeOut}`,
        },
      },
    },
  },
});

export const tab = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 0,
      border: 0,
      textAlign: 'center',
      cursor: 'pointer',
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      WebkitTapHighlightColor: 'transparent',
      selectors: { '&:focus-visible': { ...focus, zIndex: 2 } },
    },
  },
});

const selected = '&[aria-selected="true"]';
export const appearance = styleVariants({
  activity: {
    '@layer': {
      [componentLayer]: {
        ...font(body.regular),
        ...raisedCorners,
        whiteSpace: 'nowrap',
        paddingInline: s['3xl'],
        paddingBlock: s.sm,
        backgroundColor: c.bg.hover,
        color: c.text.secondary,
        '@media': {
          '(prefers-reduced-motion: no-preference)': {
            transition: `padding-block-start ${activityMotion}, padding-block-end ${activityMotion}, box-shadow ${activityMotion}, background-color ${activityMotion}, ${colorTransition}`,
          },
        },
        selectors: {
          [selected]: {
            ...font(body.bold),
            zIndex: 1,
            paddingBlock: s.md,
            backgroundColor: c.bg.default,
            color: c.text.selected,
            boxShadow: `0 -2px 4px 0 ${vars.shadowColor.overlay}`,
          },
        },
      },
    },
  },
  category: [
    pressable,
    {
      '@layer': {
        [componentLayer]: {
          ...font(body.regular),
          whiteSpace: 'nowrap',
          paddingInline: s['2xl'],
          paddingBlock: s.sm,
          borderBlockEnd: `1px solid ${c.border.divider}`,
          backgroundColor: c.bg.hover,
          color: c.text.secondary,
          transition: categoryColorTransition,
          '@media': {
            '(prefers-reduced-motion: no-preference)': {
              transition: `${categoryColorTransition}, ${pressTransition}`,
            },
          },
          selectors: {
            [selected]: {
              ...font(body.bold),
              backgroundColor: c.bg.primary,
              color: c.text.inverse,
            },
          },
        },
      },
    },
  ],
  underline: {
    '@layer': {
      [componentLayer]: {
        ...font(caption.regular),
        flex: '1 1 0',
        minWidth: 0,
        flexDirection: 'column',
        gap: s.xs,
        paddingInline: `calc(${s.xs} + ${s['3xs']})`,
        paddingBlock: s.sm,
        backgroundColor: 'transparent',
        color: c.text.unactive,
        transition: colorTransition,
        selectors: {
          [selected]: { ...font(caption.bold), color: c.text.selected },
        },
        '@container': {
          [wideUnderline]: {
            selectors: {
              [`${list.underline}[data-has-titles] &`]: {
                paddingInline: 0,
              },
            },
          },
        },
      },
    },
  },
});

export const label = style({
  '@layer': {
    [componentLayer]: { position: 'relative', maxWidth: '100%', overflowWrap: 'anywhere' },
  },
});

export const title = style({
  '@layer': {
    [componentLayer]: {
      display: 'none',
      ...font(vars.typography.header.h4),
      maxWidth: '100%',
      overflowWrap: 'anywhere',
      '@container': { [wideUnderline]: { display: 'block' } },
    },
  },
});

const dotSize = `calc(${s['2xs']} + ${s['3xs']})`;
export const dot = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      insetInlineStart: `calc(100% + ${s['3xs']})`,
      insetBlockStart: 0,
      width: dotSize,
      height: dotSize,
      borderRadius: vars.radius.full,
      backgroundColor: c.bg.error,
    },
  },
});

export const srOnly = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      clipPath: 'inset(50%)',
      overflow: 'hidden',
    },
  },
});

export const itemAction = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      gridRow: 1,
      alignSelf: 'start',
      justifySelf: 'end',
      zIndex: 3,
      marginBlockStart: s.sm,
      marginInlineEnd: s['2xs'],
      selectors: { '&[data-selected]': { marginBlockStart: s['2xs'] } },
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          transition: `margin-block-start ${activityMotion}`,
        },
        '(hover: hover) and (pointer: fine)': {
          selectors: { '&:not([data-reveal]):not(:hover):not(:focus-within)': { opacity: 0 } },
        },
      },
    },
  },
});

export const removeButton = style({
  '@layer': {
    [componentLayer]: {
      width: s.lg,
      height: s.lg,
      borderRadius: vars.radius.full,
      color: c.icon.defaultHover,
      selectors: { '&:focus-visible': focus },
    },
  },
});

export const addButton = style({
  '@layer': {
    [componentLayer]: {
      ...raisedCorners,
      height: `calc(${s.xl} + 2 * ${s.sm})`,
      minWidth: `calc(${s.xl} + 2 * ${s['3xl']})`,
      backgroundColor: c.bg.hover,
      color: c.icon.primary,
      selectors: { '&:focus-visible': focus },
    },
  },
});

export const panel = style({
  '@layer': {
    [componentLayer]: {
      flex: '1 1 auto',
      minWidth: 0,
      backgroundColor: c.bg.default,
      selectors: { '&[hidden]': { display: 'none' }, '&:focus-visible': focus },
    },
  },
});
