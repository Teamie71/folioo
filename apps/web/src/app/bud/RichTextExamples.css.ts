import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

export const stack = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.xl,
  minWidth: 0,
});

export const section = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.md,
  minWidth: 0,
  padding: vars.spacing.lg,
  borderRadius: vars.radius.md,
  border: `1px solid ${vars.color.border.divider}`,
  backgroundColor: vars.color.bg.default,
});

export const sectionHeader = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: vars.spacing.sm,
});

export const sectionTitleGroup = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing['2xs'],
  minWidth: 0,
  flex: '1 1 20rem',
});

export const cardGroup = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.md,
  minWidth: 0,
});

export const sectionAboveTitle = style([
  text.header.h5,
  {
    color: vars.color.text.default,
    margin: 0,
  },
]);

export const unbuiltCardSlot = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.sm,
  minWidth: 0,
  paddingInline: vars.spacing.xl,
  paddingBlock: vars.spacing.lg,
  borderRadius: vars.radius['2xl'],
  border: `1px dashed ${vars.color.border.placeholder}`,
  backgroundColor: vars.color.bg.default,
});

export const unbuiltSlotHeader = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: vars.spacing.xs,
});

export const plainTextBody = style([
  text.body.body2.regular,
  {
    color: vars.color.text.default,
    margin: 0,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  },
]);

export const splitCardBody = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 1px minmax(0, 1fr)',
  gap: vars.spacing['3xl'],
  minHeight: '11.375rem',
  minWidth: 0,
});

export const splitDivider = style({
  width: '1px',
  backgroundColor: vars.color.border.divider,
});

export const opinionColumn = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing['2xl'],
  minWidth: 0,
});

export const opinionList = style([
  text.textfield,
  {
    margin: 0,
    paddingInlineStart: vars.spacing.xl,
    display: 'flex',
    flexDirection: 'column',
    gap: vars.spacing.xs,
    color: vars.color.text.default,
    listStyleType: 'decimal',
  },
]);

export const emptyMessage = style([
  text.body.body2.regular,
  {
    display: 'flex',
    flex: '1 1 auto',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    color: vars.color.text.secondary,
    margin: 0,
  },
]);

export const narrowFormatBox = style({
  width: '100%',
  maxWidth: '28rem',
  minWidth: 0,
  padding: vars.spacing.md,
  borderRadius: vars.radius.md,
  border: `1px solid ${vars.color.border.divider}`,
  backgroundColor: vars.color.bg.default,
});
