import { vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

const { color, radius, typography, shadowColor } = vars;

export const legacyField = style({});

globalStyle(`${legacyField} input[aria-invalid="true"]`, {
  borderColor: color.text.error,
});

export const legacySingleBox = style({});

globalStyle(`${legacySingleBox} input:not([aria-invalid="true"]):focus`, {
  borderColor: color.border.focus,
  outline: 'none',
});

export const legacyJobDescription = style({});
globalStyle(`${legacyJobDescription} textarea`, {
  lineHeight: typography.body.body2.regular.lineHeight,
});

export const withdrawalField = style({});
globalStyle(`${withdrawalField} textarea`, {
  borderRadius: radius.md,
  lineHeight: typography.body.body2.regular.lineHeight,
});

export const legacyProfile = style({
  // 이전 PC 프로필 시안 14599:1130의 배경색에 대응하는 시맨틱 토큰이 없다.
  backgroundColor: '#fdfdfd',
});

export const mapBlock = style({
  filter: `drop-shadow(0 2px 3px ${shadowColor.mapblock})`,
});

export const mapBlockState = styleVariants({
  hover: { backgroundColor: color.bg.hover, borderColor: color.bg.hover },
  edit: { borderColor: color.border.focus },
});

export const pdfPanel = style({
  borderStartEndRadius: radius['2xl'],
  borderEndStartRadius: radius['2xl'],
  borderEndEndRadius: radius['2xl'],
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});

globalStyle(`${pdfPanel} > [role="tablist"]`, {
  borderInlineEndColor: color.border.divider,
});

export const pdfStreaming = style({ boxShadow: vars.shadow.chatCard });

export const uploadPanel = style({
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});

export const uploadButton = style({
  borderColor: color.border.primary,
  borderRadius: radius.md,
});
