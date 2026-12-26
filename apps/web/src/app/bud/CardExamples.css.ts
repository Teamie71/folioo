import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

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
