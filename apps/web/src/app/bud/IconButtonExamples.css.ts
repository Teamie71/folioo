import { vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

export const pdf = style({
  position: 'relative',
  display: 'grid',
  minHeight: '5rem',
  placeItems: 'center',
  padding: `0 ${vars.spacing['2xl']}`,
  border: `1px solid ${vars.color.border.divider}`,
  borderRadius: vars.radius.sm,
  backgroundColor: vars.color.bg.default,
});

export const pdfRemove = style({
  position: 'absolute',
  top: vars.spacing.xs,
  right: vars.spacing.xs,
  '@media': {
    '(hover: hover) and (pointer: fine)': {
      opacity: 0,
      selectors: {
        [`${pdf}:hover &, ${pdf}:focus-within &`]: { opacity: 1 },
      },
    },
  },
});
