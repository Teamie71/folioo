import { vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

const { color, radius, spacing, typography, shadowColor } = vars;
const body = typography.body.body2.regular;
const heading = typography.header.h5;

export const legacyField = style({
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.xs,
});

globalStyle(`${legacyField} > div`, { display: 'contents' });
globalStyle(`${legacyField} label`, {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  clipPath: 'inset(50%)',
});
globalStyle(`${legacyField} p`, { order: 1 });
globalStyle(`${legacyField} input[aria-invalid="true"]`, {
  borderColor: color.text.error,
});

export const legacySingleBox = style([
  legacyField,
  { maxInlineSize: '32.25rem' },
]);

globalStyle(`${legacySingleBox} input`, {
  lineHeight: typography.textfield.lineHeight,
});
globalStyle(`${legacySingleBox} input:not([aria-invalid="true"]):focus`, {
  borderColor: color.border.focus,
  outline: 'none',
});

export const legacyInline = style([
  legacyField,
  { maxInlineSize: '24.5625rem' },
]);

globalStyle(`${legacyInline} input`, {
  minBlockSize: '2.4375rem',
  paddingInline: `calc(${spacing.sm} - 1px)`,
  paddingBlock: `calc(${spacing.xs} - 1px)`,
  fontSize: heading.size,
  fontWeight: heading.weight,
  lineHeight: heading.lineHeight,
});

export const jobDescription = style({ maxInlineSize: '66rem' });
globalStyle(`${jobDescription} > div`, { rowGap: '0.375rem' });

export const legacyJobDescription = style({});
globalStyle(`${legacyJobDescription} textarea`, {
  lineHeight: body.lineHeight,
});

export const withdrawalField = style({ maxInlineSize: '64.25rem' });

globalStyle(`${withdrawalField} textarea`, {
  paddingInline: `calc(${spacing.lg} - 1px)`,
  paddingBlock: `calc(${spacing.sm} - 1px)`,
  borderRadius: radius.md,
  lineHeight: body.lineHeight,
});

export const feedbackResponse = style({ rowGap: '1.75rem' });

globalStyle(`${feedbackResponse} textarea`, {
  inlineSize: `calc(100% - ${spacing.lg})`,
  marginInlineStart: spacing.lg,
});

export const legacyProfile = style({
  inlineSize: '100%',
  maxInlineSize: '33rem',
  paddingBlock: spacing.xl,
  paddingInline: `calc(${spacing.xl} + ${spacing['2xs']})`,
  borderRadius: radius['2xl'],
  // 이전 PC 프로필 시안 14599:1130의 배경색에 대응하는 시맨틱 토큰이 없다.
  backgroundColor: '#fdfdfd',
});

export const correctionDelete = style({
  columnGap: spacing['2xs'],
  fontSize: body.size,
  fontWeight: body.weight,
  lineHeight: body.lineHeight,
});

export const profileModalEdit = style({
  inlineSize: '29.5rem',
  columnGap: spacing.lg,
});

globalStyle(`${profileModalEdit} > div`, {
  paddingBlock: spacing.xs,
  paddingInline: spacing.sm,
});

export const bareBody = style({
  fontSize: body.size,
  lineHeight: body.lineHeight,
});

export const mapBlock = style({
  boxSizing: 'border-box',
  maxInlineSize: '100%',
  paddingInline: `calc(${spacing.sm} - 1px)`,
  paddingBlock: `calc(${spacing.xs} - 1px)`,
  border: `1px solid ${color.border.divider}`,
  borderRadius: radius.md,
  backgroundColor: color.bg.default,
  filter: `drop-shadow(0 2px 3px ${shadowColor.mapblock})`,
});

export const mapBlockState = styleVariants({
  hover: { backgroundColor: color.bg.hover, borderColor: color.bg.hover },
  edit: { borderColor: color.border.focus },
});

export const pdfCanvas = style({
  minInlineSize: 0,
  maxInlineSize: '66rem',
});

export const pdfPanel = style({
  overflow: 'hidden',
  border: `1px solid ${color.border.divider}`,
  borderRadius: `0 ${radius['2xl']} ${radius['2xl']} ${radius['2xl']}`,
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});

globalStyle(`${pdfPanel} > [role="tablist"]`, {
  alignSelf: 'stretch',
  borderInlineEnd: `1px solid ${color.border.divider}`,
});
globalStyle(`${pdfPanel} > [role="tablist"] > [role="tab"]`, {
  boxSizing: 'border-box',
  blockSize: '3rem',
  inlineSize: '5.25rem',
  paddingInline: spacing['2xs'],
  '@media': { '(min-width: 48rem)': { inlineSize: '7.5rem' } },
});

export const pdfStreaming = style({ boxShadow: vars.shadow.chatCard });

export const uploadPanel = style({
  minBlockSize: '13.625rem',
  borderRadius: radius.xl,
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});

export const uploadButton = style({
  minBlockSize: '11rem',
  borderColor: color.border.primary,
  borderRadius: radius.md,
  fontSize: typography.caption.caption1.regular.size,
  color: color.text.secondary,
});

export const pdfBullets = style({
  minBlockSize: '24.6875rem',
  paddingBlock: spacing.xl,
  paddingInline: spacing.md,
  '@media': {
    '(min-width: 48rem)': {
      paddingInline: `calc(${spacing['2xl']} + ${spacing['2xs']})`,
    },
  },
});

export const pdfBullet = style({
  fontSize: body.size,
  lineHeight: typography.textfield.lineHeight,
});
