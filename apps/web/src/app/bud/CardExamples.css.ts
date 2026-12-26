import { text, vars } from '@bud-design/tokens';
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

export const hollandTraitsButton = style([
  text.caption.caption2,
  {
    display: 'inline-flex',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: vars.spacing['2xs'],
    padding: `${vars.spacing['2xs']} ${vars.spacing.xs}`,
    border: `1px solid ${vars.color.border.divider}`,
    borderRadius: vars.radius.md,
    backgroundColor: vars.color.bg.secondary,
    color: vars.color.text.default,
    cursor: 'pointer',
    ':hover': { backgroundColor: vars.color.bg.secondaryHover },
    ':active': { backgroundColor: vars.color.bg.secondaryPressed },
    ':focus-visible': {
      borderColor: vars.color.border.primary,
      outline: 'none',
    },
  },
]);
