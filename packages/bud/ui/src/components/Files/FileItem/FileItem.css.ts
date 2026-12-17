import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

const withinBorder = (spacing: string) => 'calc(' + spacing + ' - 1px)';
const rowRemoveSize = '1.125rem';

export const surface = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      boxSizing: 'border-box',
      gap: vars.spacing.xs,
      minWidth: 0,
      borderWidth: 1,
      borderStyle: 'solid',
      borderRadius: vars.radius.lg,
      backgroundColor: vars.color.bg.default,
    },
  },
});

export const tile = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      minHeight: '11.125rem',
      flexDirection: 'column',
      justifyContent: 'center',
      padding: withinBorder(vars.spacing.sm),
      borderColor: vars.color.border.button,
    },
  },
});

export const row = style({
  '@layer': {
    [componentLayer]: {
      width: '16.375rem',
      maxWidth: '100%',
      minHeight: '4rem',
      paddingBlock: withinBorder(vars.spacing.sm),
      paddingInline: withinBorder(vars.spacing.md),
      borderColor: vars.color.border.divider,
    },
  },
});

export const pdfIcon = style({
  '@layer': { [componentLayer]: { display: 'block', flexShrink: 0 } },
});

export const tileInfo = style({
  '@layer': { [componentLayer]: { maxWidth: '100%' } },
});

export const rowInfo = style({
  '@layer': { [componentLayer]: { flex: 1, minWidth: 0 } },
});

export const fileName = style([
  text.caption.caption1.regular,
  { '@layer': { [componentLayer]: { display: 'block', color: vars.color.text.default } } },
]);

export const tileName = style({
  '@layer': {
    [componentLayer]: { textAlign: 'center', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' },
  },
});

export const rowName = style({
  '@layer': {
    [componentLayer]: {
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
  },
});

export const fileSize = style([
  text.caption.caption2,
  { '@layer': { [componentLayer]: { display: 'block', color: vars.color.text.secondary } } },
]);

export const remove = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        position: 'absolute',
        display: 'grid',
        placeItems: 'center',
        boxSizing: 'border-box',
        padding: 0,
        border: 0,
        borderRadius: vars.radius.xs,
        backgroundColor: vars.color.icon.default,
        cursor: 'pointer',
        transition: pressTransition,
        '@media': {
          '(hover: hover)': {
            selectors: { '&:hover': { backgroundColor: vars.color.icon.defaultHover } },
          },
        },
      },
    },
  },
]);

export const removeFromTile = style({
  '@layer': {
    [componentLayer]: {
      top: withinBorder(vars.spacing.sm),
      right: withinBorder(vars.spacing.sm),
      width: vars.spacing.xl,
      height: vars.spacing.xl,
    },
  },
});

export const removeFromRow = style({
  '@layer': {
    [componentLayer]: {
      top: withinBorder(vars.spacing.xs),
      right: withinBorder(vars.spacing.xs),
      width: rowRemoveSize,
      height: rowRemoveSize,
    },
  },
});

export const rowRemoveIcon = style({
  '@layer': {
    [componentLayer]: {
      width: rowRemoveSize,
      height: rowRemoveSize,
    },
  },
});
