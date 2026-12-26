import { vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

export const promptHover = style({
  '@media': {
    '(hover: hover)': {
      selectors: { '&:hover': { backgroundColor: vars.color.bg.hover } },
    },
  },
});
