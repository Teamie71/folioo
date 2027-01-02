import { style } from '@vanilla-extract/css';
import { text, vars } from '@bud-design/tokens';
import { componentLayer } from '../../../layers.css';

const desktop = 'screen and (min-width: 48rem)';
export const mobile = 'screen and (width < 48rem)';
const mobileTitle = vars.typography.body.body2.semibold;
export const modalPanelShadow = `0 8px 20px 0 ${vars.shadowColor.overlay}`;

export const overlay = style({
  '@layer': {
    [componentLayer]: {
      position: 'fixed',
      inset: 0,
      zIndex: 100,
      display: 'grid',
      placeItems: 'center',
      overflowY: 'auto',
      boxSizing: 'border-box',
      padding: vars.spacing.md,
      backgroundColor: 'rgb(0 0 0 / 40%)',
    },
  },
});

export const modalOverlay = style([
  overlay,
  { '@layer': { [componentLayer]: { backgroundColor: vars.shadowColor.overlay } } },
]);

export const panel = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xs,
      boxSizing: 'border-box',
      width: '100%',
      maxWidth: '17.5rem',
      paddingBlock: vars.spacing['2xl'],
      paddingInline: vars.spacing.xl,
      borderRadius: vars.radius.xl,
      backgroundColor: vars.color.bg.default,
      boxShadow: modalPanelShadow,
      textAlign: 'center',
      '@media': {
        [desktop]: {
          width: 'max-content',
          maxWidth: 'min(100%, 32.625rem)',
          gap: vars.spacing.lg,
          borderRadius: vars.radius['2xl'],
          paddingBlock: vars.spacing['4xl'],
          paddingInline: vars.spacing['5xl'],
        },
      },
    },
  },
});

export const title = style({
  '@layer': {
    [componentLayer]: {
      margin: vars.spacing.none,
      color: vars.color.text.default,
      fontFamily: `${vars.typography.font.default}, -apple-system, BlinkMacSystemFont, system-ui, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`,
      fontSize: vars.typography.header.h5.size,
      fontWeight: vars.typography.header.h5.weight,
      lineHeight: vars.typography.header.h5.lineHeight,
      letterSpacing: vars.typography.header.h5.letterSpacing,
      overflowWrap: 'anywhere',
      whiteSpace: 'pre-line',
      '@media': {
        [mobile]: {
          fontSize: mobileTitle.size,
          fontWeight: mobileTitle.weight,
          lineHeight: mobileTitle.lineHeight,
          letterSpacing: mobileTitle.letterSpacing,
        },
      },
    },
  },
});

export const description = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        margin: vars.spacing.none,
        color: vars.color.text.secondary,
        overflowWrap: 'anywhere',
        whiteSpace: 'pre-line',
      },
    },
  },
]);

export const close = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      top: vars.spacing.sm,
      right: vars.spacing.sm,
      width: vars.spacing.xl,
      height: vars.spacing.xl,
      padding: vars.spacing.none,
      border: 0,
      borderRadius: vars.radius.xs,
      display: 'grid',
      placeItems: 'center',
      background: 'transparent',
      color: vars.color.icon.strong,
      cursor: 'pointer',
      selectors: {
        '&:focus-visible': {
          outline: `2px solid ${vars.color.border.focus}`,
          outlineOffset: vars.spacing['3xs'],
        },
      },
    },
  },
});

export const desktopClose = style([
  close,
  {
    '@layer': {
      [componentLayer]: {
        '@media': {
          [mobile]: {
            display: 'none',
          },
        },
      },
    },
  },
]);
