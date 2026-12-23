import { vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

export const experienceDeleteModalPanel = style({
  paddingInline: vars.spacing.md,
  '@media': {
    'screen and (min-width: 48rem)': {
      width: '31.25rem',
      paddingInline: vars.spacing['4xl'],
      gap: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
    },
  },
});
