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
