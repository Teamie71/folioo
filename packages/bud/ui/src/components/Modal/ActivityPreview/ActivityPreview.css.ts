import { text, vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';
import { close, modalPanelShadow } from '../Modal/Modal.css';

const navSize = `calc(${vars.spacing['3xl']} + ${vars.spacing['2xs']})`;
const overlayPosition = { position: 'absolute', inset: 0, zIndex: 20 } as const;

export const backdrop = style({
  '@layer': {
    [componentLayer]: {
      ...overlayPosition,
      backgroundColor: 'rgb(0 0 0 / 40%)',
    },
  },
});

export const layout = style({
  '@layer': {
    [componentLayer]: {
      ...overlayPosition,
      display: 'grid',
      gridTemplateColumns: `${navSize} minmax(0, 66.75rem) ${navSize}`,
      gridTemplateRows: 'minmax(0, 1fr)',
      justifyContent: 'center',
      alignItems: 'center',
      gap: vars.spacing.sm,
      boxSizing: 'border-box',
      paddingBlock: `min(5%, ${vars.spacing['2xl']})`,
      paddingInline: `clamp(${vars.spacing.xs}, 2.6%, ${vars.spacing['2xl']})`,
      pointerEvents: 'none',
    },
  },
});

export const panel = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      gridColumn: 2,
      gridRow: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.md,
      boxSizing: 'border-box',
      height: '43.75rem',
      maxHeight: '100%',
      padding: vars.spacing['3xl'],
      borderRadius: vars.radius.xl,
      backgroundColor: vars.color.bg.default,
      boxShadow: modalPanelShadow,
      color: vars.color.text.default,
      pointerEvents: 'auto',
    },
  },
});

export const title = style([
  text.body.body2.semibold,
  {
    '@layer': {
      [componentLayer]: {
        flexShrink: 0,
        margin: vars.spacing.none,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        outline: 'none',
      },
    },
  },
]);

export const closeButton = style([
  close,
  {
    '@layer': {
      [componentLayer]: {
        top: vars.spacing.md,
        right: vars.spacing.md,
      },
    },
  },
]);

export const body = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 auto',
      gap: vars.spacing.md,
      minHeight: 0,
      overflowY: 'auto',
      overscrollBehaviorY: 'contain',
      selectors: {
        '&:focus-visible': {
          outline: `2px solid ${vars.color.border.focus}`,
          outlineOffset: vars.spacing['3xs'],
        },
      },
      '@supports': {
        'not selector(::-webkit-scrollbar)': {
          scrollbarWidth: 'thin',
          scrollbarColor: `${vars.color.bg.unactive} transparent`,
        },
      },
    },
  },
});

globalStyle(`${body}::-webkit-scrollbar`, {
  '@layer': { [componentLayer]: { width: vars.spacing['2xs'] } },
});

globalStyle(`${body}::-webkit-scrollbar-thumb`, {
  '@layer': {
    [componentLayer]: {
      borderRadius: vars.radius.full,
      backgroundColor: vars.color.bg.unactive,
    },
  },
});

export const navButton = style({
  '@layer': {
    [componentLayer]: {
      gridRow: 1,
      borderRadius: vars.radius.full,
      pointerEvents: 'auto',
    },
  },
});

export const navIcon = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      placeItems: 'center',
      boxSizing: 'border-box',
      width: navSize,
      height: navSize,
      border: `1px solid ${vars.color.icon.inverse}`,
      borderRadius: vars.radius.full,
      backgroundColor: `color-mix(in srgb, ${vars.color.bg.default} 60%, transparent)`,
      boxShadow: `0 2px 4px ${vars.shadowColor.default}`,
      color: vars.color.icon.inverse,
    },
  },
});

export const navDirections = styleVariants({
  previous: { '@layer': { [componentLayer]: { gridColumn: 1 } } },
  next: { '@layer': { [componentLayer]: { gridColumn: 3 } } },
});

globalStyle(`${navDirections.previous} ${navIcon} > svg`, {
  '@layer': { [componentLayer]: { transform: 'scaleX(-1)' } },
});

export const section = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      gap: vars.spacing.xs,
    },
  },
});

export const sectionTitle = style([
  text.caption.caption1.semibold,
  { '@layer': { [componentLayer]: { margin: vars.spacing.none, overflowWrap: 'anywhere' } } },
]);

export const items = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        margin: vars.spacing.none,
        paddingInlineStart: vars.spacing.lg,
        listStyleType: 'disc',
        overflowWrap: 'anywhere',
        whiteSpace: 'pre-wrap',
      },
    },
  },
]);

export const untitledItem = style({
  '@layer': { [componentLayer]: { listStyleType: 'none' } },
});
