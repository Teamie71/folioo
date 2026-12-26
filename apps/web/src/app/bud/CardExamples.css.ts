import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

export const reviewTabs = style({});

globalStyle(`${reviewTabs} > div:has([role="tablist"])`, {
  paddingInlineStart: vars.spacing.xs,
  marginInlineStart: `calc(-1 * ${vars.spacing.xs})`,
});

export const reviewPanel = style({});

globalStyle(`${reviewPanel} > div`, {
  borderTopLeftRadius: vars.radius.none,
});

export const reviewPanelContent = style({
  padding: `${vars.spacing.xl} ${vars.spacing.md}`,
  '@media': {
    '(min-width: 48rem)': {
      padding: `${vars.spacing['4xl']} ${vars.spacing['3xl']}`,
    },
  },
});

const traitsLabel = vars.typography.caption.caption2;

export const hollandTraitsButton = style({
  isolation: 'isolate',
  alignSelf: 'flex-end',
  gap: vars.spacing['2xs'],
  padding: `${vars.spacing['2xs']} ${vars.spacing.xs}`,
  borderColor: '#e9eaec',
  borderRadius: vars.radius.md,
  backgroundColor: vars.color.bg.secondary,
  color: vars.color.text.default,
  fontSize: traitsLabel.size,
  fontWeight: traitsLabel.weight,
  lineHeight: traitsLabel.lineHeight,
  letterSpacing: traitsLabel.letterSpacing,
  ':active': { backgroundColor: vars.color.bg.secondaryPressed },
  selectors: {
    '&:hover:not(:active)': { backgroundColor: vars.color.bg.secondary },
  },
  '@media': {
    '(hover: hover) and (pointer: fine)': {
      selectors: {
        // Hover has its own layer so ActionButton keeps its press transition.
        '&::before': {
          content: '""',
          position: 'absolute',
          inset: 0,
          zIndex: -1,
          borderRadius: `calc(${vars.radius.md} - 1px)`,
          backgroundColor: vars.color.bg.secondaryHover,
          opacity: 0,
          pointerEvents: 'none',
          transition: 'opacity 150ms cubic-bezier(0.4, 0, 0.2, 1)',
        },
        '&:hover:not(:active)::before': { opacity: 1 },
        '&:active::before': { transition: 'none' },
      },
    },
  },
  ':focus-visible': {
    borderColor: vars.color.border.primary,
    outline: 'none',
  },
});
