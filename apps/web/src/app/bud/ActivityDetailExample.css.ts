import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

const { spacing, color, radius, shadow } = vars;

export const bullets = style({
  paddingInlineStart: spacing.xl,
});

globalStyle(`${bullets} > li`, { position: 'relative' });
// Figma 15082:3706에서 불릿은 글자 시작점보다 14px 앞에 있는 3px 점이다.
globalStyle(`${bullets} > li::before`, {
  content: '""',
  position: 'absolute',
  insetBlockStart: '0.5lh',
  insetInlineStart: `calc(-1 * (${spacing.sm} + ${spacing['3xs']}))`,
  inlineSize: '0.1875rem',
  blockSize: '0.1875rem',
  borderRadius: radius.full,
  backgroundColor: 'currentColor',
});

export const actionButton = style({
  inlineSize: spacing['2xl'],
  blockSize: spacing['3xl'],
  justifyContent: 'flex-end',
  paddingInlineEnd: spacing.sm,
  borderRadius: radius.md,
});

export const moreIcon = style({
  inlineSize: '0.1875rem',
  blockSize: '0.9375rem',
});
export const popover = style({ boxShadow: shadow.dropdown });

export const option = style({
  padding: `${spacing['2xs']} ${spacing.xs}`,
  borderRadius: radius.sm,
  cursor: 'pointer',
  textAlign: 'start',
  selectors: {
    '&:hover, &:focus-visible': { backgroundColor: color.bg.hover },
  },
});
