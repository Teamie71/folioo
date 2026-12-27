import { vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

export const promptHeading = style({
  position: 'relative',
  paddingInlineStart: vars.spacing.md,
  '::before': {
    content: '""',
    position: 'absolute',
    insetBlockStart: vars.spacing['2xs'],
    insetInlineStart: 0,
    width: '9px',
    height: '9px',
    borderRadius: vars.radius.full,
    opacity: 0.6,
    backgroundImage: `linear-gradient(180deg, ${vars.color.gradient.top}, ${vars.color.gradient.bottom})`,
  },
});

export const promptItems = style({
  position: 'relative',
  display: 'grid',
  gap: vars.spacing.xs,
  paddingInlineStart: vars.spacing.sm,
  '::before': {
    content: '""',
    position: 'absolute',
    insetBlock: 0,
    insetInlineStart: vars.spacing['2xs'],
    width: '1px',
    backgroundColor: vars.color.border.divider,
  },
});

const buttonBase = style({
  justifyContent: 'flex-start',
  whiteSpace: 'normal',
  textAlign: 'start',
  padding: '0.625rem',
  borderColor: vars.color.border.divider,
  borderRadius: vars.radius.lg,
});

export const inlinePromptButton = style([
  buttonBase,
  { selectors: { '&[data-muted]': { backgroundColor: vars.color.bg.hover } } },
]);

export const promptButton = style([
  buttonBase,
  {
    overflowWrap: 'anywhere',
    backgroundColor: vars.color.bg.default,
    color: vars.color.text.secondary,
    selectors: {
      '&:hover, &:active': {
        backgroundColor: vars.color.bg.default,
        borderColor: vars.color.border.placeholder,
        color: vars.color.text.default,
      },
    },
    '@media': {
      '(hover: hover)': {
        ':hover': { boxShadow: `0 6px 16px ${vars.shadowColor.overlay}` },
      },
    },
  },
]);
