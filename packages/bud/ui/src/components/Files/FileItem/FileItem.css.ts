import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

const rowRemoveInset = vars.spacing.xs;
const rowRemoveSize = `calc(${vars.spacing.md} + ${vars.spacing['3xs']})`;

export const surface = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      boxSizing: 'border-box',
      gap: vars.spacing.xs,
      minWidth: 0,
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
      boxShadow: `inset 0 0 0 1px ${vars.color.border.button}`,
    },
  },
});

export const row = style({
  '@layer': {
    [componentLayer]: {
      width: '16.375rem',
      maxWidth: '100%',
      minHeight: '4rem',
      paddingBlock: vars.spacing.sm,
      paddingInline: vars.spacing.md,
      // 안쪽 테두리는 Row의 외곽 높이와 패딩에 영향을 주지 않는다.
      boxShadow: `inset 0 0 0 1px ${vars.color.border.divider}`,
    },
  },
});

export const rowError = style({
  '@layer': {
    [componentLayer]: {
      boxShadow: `inset 0 0 0 1px ${vars.color.border.error}`,
    },
  },
});

export const rowWithRemove = style({
  '@layer': {
    [componentLayer]: {
      paddingInlineEnd: `calc(${rowRemoveInset} + ${rowRemoveSize} + ${vars.spacing['3xs']})`,
    },
  },
});

export const pdfIcon = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      flexShrink: 0,
    },
  },
});

export const customIcon = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      placeItems: 'center',
      inlineSize: '2.5rem',
      blockSize: '2.5rem',
      flexShrink: 0,
      color: vars.color.icon.default,
    },
  },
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

export const statusError = style({
  '@layer': {
    [componentLayer]: {
      color: vars.color.text.error,
    },
  },
});

export const action = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      flexShrink: 0,
    },
  },
});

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

const visibleTileRemove = { opacity: 1, pointerEvents: 'auto' } as const;

export const removeFromTile = style({
  '@layer': {
    [componentLayer]: {
      insetBlockStart: vars.spacing.sm,
      insetInlineEnd: vars.spacing.sm,
      width: vars.spacing.xl,
      height: vars.spacing.xl,
      '@media': {
        '(hover: hover)': {
          opacity: 0,
          pointerEvents: 'none',
          selectors: {
            [`${tile}:hover > &`]: visibleTileRemove,
            '&:focus-visible': visibleTileRemove,
          },
        },
        '(hover: hover) and (prefers-reduced-motion: no-preference)': {
          transition: `${pressTransition}, opacity 150ms cubic-bezier(0.4, 0, 0.2, 1)`,
        },
      },
    },
  },
});

export const removeFromRow = style({
  '@layer': {
    [componentLayer]: {
      insetBlockStart: rowRemoveInset,
      insetInlineEnd: rowRemoveInset,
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
