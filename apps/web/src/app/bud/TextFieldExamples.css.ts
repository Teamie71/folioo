import { vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

const { color, typography, shadowColor } = vars;

export const legacyField = style({});

globalStyle(`${legacyField} input`, {
  border: `1px solid ${color.border.placeholder}`,
  boxShadow: 'none',
});

globalStyle(`${legacyField} input[aria-invalid="true"]`, {
  borderColor: color.text.error,
});

globalStyle(`${legacyField} input:focus-visible`, {
  outline: `1px solid ${color.border.focus}`,
  '@media': {
    '(forced-colors: active)': { outline: '2px solid Highlight' },
  },
});

export const legacySingleBox = style({});

globalStyle(`${legacySingleBox} input:not([aria-invalid="true"]):focus`, {
  borderColor: color.border.focus,
  outline: 'none',
  '@media': {
    '(forced-colors: active)': { outline: '2px solid Highlight' },
  },
});

export const previousJdInvalidField = style({});
globalStyle(`${previousJdInvalidField} textarea`, {
  lineHeight: typography.body.body2.regular.lineHeight,
});

export const withdrawalField = style({});
globalStyle(`${withdrawalField} textarea`, {
  paddingInline: vars.spacing.lg,
  paddingBlock: vars.spacing.sm,
  lineHeight: typography.body.body2.regular.lineHeight,
});

export const profileModalNameEditor = style({});

// Figma 14756:382. 최신 PC 모달 예시는 공용 편집기보다 넓은 행과 1px 테두리를 쓴다.
globalStyle(profileModalNameEditor, {
  inlineSize: '29.5rem',
  gap: vars.spacing.lg,
});

globalStyle(`${profileModalNameEditor} > div`, {
  paddingInline: `calc(${vars.spacing.sm} + 1px)`,
});

globalStyle(`${profileModalNameEditor} > [data-editing]`, {
  paddingBlock: `calc(${vars.spacing.xs} + 1px)`,
  marginBlock: `calc(-1 * (${vars.spacing.xs} + 1px))`,
});

globalStyle(`${profileModalNameEditor} input`, {
  insetInlineStart: `calc(${vars.spacing.sm} + 1px)`,
  insetBlockStart: `calc(${vars.spacing.xs} + 1px)`,
  inlineSize: `calc(100% - 2 * (${vars.spacing.sm} + 1px))`,
});

export const legacyProfile = style({
  // FO-238 토큰 예외. 이전 PC 프로필 표시·편집 예제의 카드 배경 (Figma 14599:1130).
  backgroundColor: '#fdfdfd',
});

export const mapBlock = style({
  filter: `drop-shadow(0 2px 3px ${shadowColor.mapblock})`,
  selectors: {
    '&:focus-within': { borderColor: color.border.focus },
  },
  '@media': {
    '(forced-colors: active)': {
      selectors: {
        '&:focus-within': { outline: '2px solid Highlight' },
      },
    },
  },
});

globalStyle(`${mapBlock} > textarea:focus-visible`, {
  outline: 'none',
});

export const mapBlockState = styleVariants({
  hover: { backgroundColor: color.bg.hover, borderColor: color.bg.hover },
  edit: { borderColor: color.border.focus },
});

export const pdfPanel = style({
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});

export const pdfStreaming = style({
  boxShadow: `0 4px 8px 0 ${shadowColor.overlay}`,
});

export const uploadPanel = style({
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});
