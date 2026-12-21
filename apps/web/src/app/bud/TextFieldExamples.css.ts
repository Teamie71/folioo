import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

const { color, typography, shadowColor } = vars;

export const legacyField = style({});

globalStyle(`${legacyField} input`, {
  border: `1px solid ${color.border.placeholder}`,
  boxShadow: 'none',
});

globalStyle(`${legacyField} input[aria-invalid="true"]`, {
  borderColor: color.text.error,
});

globalStyle(`${legacyField} input:not([aria-invalid="true"]):focus-visible`, {
  outline: `1px solid ${color.border.focus}`,
});

globalStyle(`${legacyField} input:focus-visible`, {
  '@media': {
    '(forced-colors: active)': { outline: '2px solid Highlight' },
  },
});

export const legacySingleBox = style({});

globalStyle(`${legacySingleBox} input:not([aria-invalid="true"]):focus`, {
  borderColor: color.border.primary,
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

// Figma 14756:382. 최신 PC 모달의 버튼 간격과 1px 테두리까지 반영한 여백.
globalStyle(profileModalNameEditor, {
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

export const profileEmail = style({
  paddingInlineStart: vars.spacing.sm,
  selectors: {
    [`${profileModalNameEditor} + &`]: {
      paddingInlineStart: `calc(${vars.spacing.sm} + 1px)`,
    },
  },
});

export const legacyProfile = style({
  // FO-238 토큰 예외. 이전 PC 프로필 표시·편집 예제의 카드 배경 (Figma 14599:1130).
  backgroundColor: '#fdfdfd',
});

export const experienceGroupName = style({
  display: 'flex',
  alignItems: 'center',
  gap: vars.spacing.xs,
  minInlineSize: 0,
  paddingBlock: vars.spacing['2xs'],
  paddingInline: vars.spacing.xs,
  borderRadius: vars.radius.md,
  '@media': {
    '(hover: hover)': {
      selectors: {
        // 레거시 그룹 행의 gray3. BUD의 일반 hover 토큰보다 한 단계 진하다.
        '&:hover': { backgroundColor: color.bg.unselected },
      },
    },
  },
});

export const experienceSidebarActivityName = style({
  minInlineSize: 0,
  marginInlineStart: vars.spacing.xl,
  paddingBlock: vars.spacing['2xs'],
  paddingInlineStart: vars.spacing.sm,
  paddingInlineEnd: vars.spacing['2xs'],
  borderRadius: vars.radius.md,
  backgroundColor: color.bg.unselected,
});

globalStyle(`${experienceSidebarActivityName} > textarea`, {
  fontWeight: typography.body.body2.regular.weight,
});

export const activityBlockPadding = style({ padding: vars.spacing.md });

export const activityBlockRow = style({
  paddingInline: vars.spacing['2xs'],
  borderRadius: vars.radius.sm,
  selectors: {
    '&:focus-within': { backgroundColor: color.bg.secondary },
  },
  '@media': {
    '(hover: hover)': {
      selectors: {
        '&:hover': { backgroundColor: color.bg.secondary },
      },
    },
  },
});

globalStyle(`${activityBlockRow} > textarea:focus-visible`, {
  outline: 'none',
});

export const activityDropdownContent = style({});

// 이 드롭다운 예제에서는 Accordion이 감싸는 본문 표면도 테두리 없이 표시한다.
globalStyle(`div:has(> ${activityDropdownContent})`, {
  padding: vars.spacing.none,
  boxShadow: 'none',
  backgroundColor: 'transparent',
});

const mapHover = {
  backgroundColor: color.bg.hover,
  borderColor: color.bg.hover,
};
export const mapBlock = style({
  filter: `drop-shadow(0 2px 3px ${shadowColor.mapblock})`,
  selectors: {
    '&[data-preview="hover"]:not(:focus-within)': mapHover,
    '&:focus-within': { backgroundColor: color.bg.default },
    '&[data-editing], &[data-preview="edit"]': {
      backgroundColor: color.bg.default,
      borderColor: color.border.focus,
    },
  },
  '@media': {
    '(hover: hover)': {
      selectors: {
        '&:hover:not([data-preview], [data-editing], :focus-within)': mapHover,
      },
    },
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

export const pdfPanel = style({
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});

export const pdfStreaming = style({
  boxShadow: `0 4px 8px 0 ${shadowColor.overlay}`,
});

export const uploadPanel = style({
  boxShadow: `0 4px 8px ${shadowColor.default}`,
});
