import { text, vars } from '@bud-design/tokens';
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

const sidebarDropLine = {
  content: '""',
  position: 'absolute',
  insetInline: vars.spacing['2xs'],
  blockSize: vars.spacing['3xs'],
  backgroundColor: color.border.primary,
  pointerEvents: 'none',
  zIndex: 1,
} as const;

export const experienceSidebarGroup = style({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing['2xs'],
  selectors: {
    '&[data-drop-position="before"]::before': {
      ...sidebarDropLine,
      insetBlockStart: -3,
    },
    '&[data-drop-position="after"]::after': {
      ...sidebarDropLine,
      insetBlockEnd: -3,
    },
    '&[data-drop-position="inside"]::after': {
      ...sidebarDropLine,
      insetBlockEnd: -3,
      insetInlineStart: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
    },
  },
});

export const experienceSidebarActivity = style({
  position: 'relative',
  marginInlineStart: vars.spacing.xl,
  selectors: {
    '&[data-drop-position="before"]::before': {
      ...sidebarDropLine,
      insetBlockStart: -3,
    },
    '&[data-drop-position="after"]::after': {
      ...sidebarDropLine,
      insetBlockEnd: -3,
    },
  },
});

export const experienceSidebarRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: vars.spacing.xs,
  minInlineSize: 0,
  paddingBlock: vars.spacing['2xs'],
  paddingInline: vars.spacing.xs,
  borderRadius: vars.radius.md,
  selectors: {
    '&[data-sidebar-row="활동"]': {
      gap: 0,
      paddingInlineStart: vars.spacing.sm,
      paddingInlineEnd: vars.spacing['2xs'],
    },
    '&[data-selected]': { backgroundColor: color.bg.unselected },
    '&[data-dragging]': { opacity: 0.4 },
  },
  '@media': {
    '(hover: hover)': {
      selectors: {
        '&:hover:not([data-unclassified])': {
          backgroundColor: color.bg.unselected,
        },
      },
    },
  },
});

globalStyle(`${experienceSidebarRow} textarea`, {
  fontWeight: typography.body.body2.regular.weight,
});

export const experienceSidebarActions = style({
  display: 'flex',
  flexShrink: 0,
  alignItems: 'center',
  selectors: {
    [`${experienceSidebarRow}[data-sidebar-row="그룹"] &`]: {
      gap: vars.spacing.xs,
    },
  },
  '@media': {
    '(hover: hover)': {
      opacity: 0,
      pointerEvents: 'none',
      selectors: {
        [`${experienceSidebarRow}:hover &`]: {
          opacity: 1,
          pointerEvents: 'auto',
        },
        '&:has(:focus-visible), &[data-menu-open]': {
          opacity: 1,
          pointerEvents: 'auto',
        },
      },
    },
  },
});

export const experienceSidebarAction = style({
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  inlineSize: vars.spacing.md,
  blockSize: vars.spacing.md,
  borderRadius: vars.radius.xs,
  cursor: 'pointer',
  selectors: {
    '&:focus-visible': { outline: 'none' },
  },
});

export const experienceSidebarDragHandle = style([
  experienceSidebarAction,
  {
    cursor: 'grab',
    userSelect: 'none',
    selectors: {
      '&:active': { cursor: 'grabbing' },
    },
  },
]);

export const experienceSidebarDetailName = style([
  text.header.h5,
  {
    '@media': {
      '(width < 48rem)': {
        fontSize: typography.body.body2.semibold.size,
        fontWeight: typography.body.body2.semibold.weight,
        lineHeight: typography.body.body2.semibold.lineHeight,
      },
    },
  },
]);

export const experienceSidebarEmptyAction = style({
  '@media': {
    '(width < 48rem)': {
      fontSize: typography.body.body2.semibold.size,
      fontWeight: typography.body.body2.semibold.weight,
      lineHeight: typography.body.body2.semibold.lineHeight,
      boxShadow: `0 0 4px ${shadowColor.default}`,
    },
  },
});

export const experienceSidebarDeleteModal = style({
  paddingInline: vars.spacing.md,
  '@media': {
    'screen and (min-width: 48rem)': {
      width: '31.25rem',
      paddingInline: vars.spacing['4xl'],
      gap: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
    },
  },
});

export const activityBlockPadding = style({ padding: vars.spacing.md });
export const activityBlockList = style({ gap: vars.spacing['3xs'] });

export const activitySectionList = style({ gap: vars.spacing.lg });
export const activityListExample = style({});
const activityBlockDropLine = {
  content: '""',
  display: 'block',
  position: 'absolute',
  insetInline: vars.spacing['2xs'],
  blockSize: vars.spacing['3xs'],
  backgroundColor: color.border.primary,
  zIndex: 1,
  pointerEvents: 'none',
} as const;

export const activityBlockItem = style({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing['3xs'],
  minInlineSize: 0,
  selectors: {
    '&[data-dragged-body]': {
      marginInline: `calc(-1 * ${vars.spacing['2xs']})`,
      paddingInline: vars.spacing['2xs'],
      paddingBlock: vars.spacing['3xs'],
      borderRadius: vars.radius.sm,
      backgroundColor: color.bg.secondary,
    },
    '&[data-drop-position=before]::before': {
      ...activityBlockDropLine,
      insetBlockStart: `calc(-1 * ${vars.spacing['3xs']})`,
    },
    '&[data-drop-position=after]::after': {
      ...activityBlockDropLine,
      insetBlockEnd: `calc(-1 * ${vars.spacing['3xs']})`,
    },
  },
});
globalStyle(
  `${activitySectionList} > ${activityBlockItem}[data-drop-position=before]::before`,
  {
    insetBlockStart: `calc(-1 * ${vars.spacing.lg} / 2 - 1px)`,
  },
);
globalStyle(
  `${activitySectionList} > ${activityBlockItem}[data-drop-position=after]::after`,
  {
    insetBlockEnd: `calc(-1 * ${vars.spacing.lg} / 2 - 1px)`,
  },
);
globalStyle(
  `${activitySectionList} > ${activityBlockItem} > [data-section-drop-inside]`,
  {
    position: 'relative',
  },
);
globalStyle(
  `${activitySectionList} > ${activityBlockItem} > [data-section-drop-inside]::after`,
  {
    ...activityBlockDropLine,
    insetInlineStart: `calc(${vars.spacing.md} + ${vars.spacing.xl} + ${vars.spacing['2xs']} + 1px)`,
    insetInlineEnd: `calc(${vars.spacing.md} + ${vars.spacing['2xs']} + 1px)`,
    insetBlockEnd: `calc(${vars.spacing.md} - 1px)`,
  },
);
globalStyle(
  `${activitySectionList} > ${activityBlockItem} > [data-section-drop-inside][data-empty-section]::after`,
  {
    insetBlockStart: vars.spacing.md,
    insetBlockEnd: 'auto',
  },
);

export const activityBlockChildren = style({
  marginInlineStart: vars.spacing.xl,
});

export const activityBlockRow = style({
  position: 'relative',
  marginInline: `calc(-1 * ${vars.spacing['2xs']})`,
  paddingInline: vars.spacing['2xs'],
  borderRadius: vars.radius.sm,
  selectors: {
    '&[data-drop-inside]': { backgroundColor: color.bg.secondary },
    '&[data-drop-inside]::after': {
      ...activityBlockDropLine,
      insetInlineStart: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
      insetBlockEnd: `calc(-1 * ${vars.spacing['3xs']})`,
    },
  },
  '@media': {
    '(hover: hover)': {
      selectors: {
        '&:not([data-section-heading], [data-dragging]):hover': {
          backgroundColor: color.bg.secondary,
        },
      },
    },
  },
});

export const activityBlockBullet = style({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  inlineSize: vars.spacing.xl,
  blockSize: '1lh',
  color: color.text.default,
  selectors: {
    '&::before': {
      content: '""',
      inlineSize: vars.spacing['2xs'],
      blockSize: vars.spacing['2xs'],
      borderRadius: vars.radius.full,
      backgroundColor: 'currentColor',
    },
    [`${activityBlockRow}[data-dragging] > &`]: {
      color: color.text.placeholder,
    },
  },
});

export const activitySectionHeading = style({
  marginBlockEnd: `calc(${vars.spacing.xs} - ${vars.spacing['3xs']})`,
  fontSize: typography.body.body2.semibold.size,
  lineHeight: typography.body.body2.semibold.lineHeight,
  fontWeight: typography.body.body2.semibold.weight,
  '@media': {
    '(hover: none)': {
      touchAction: 'pan-y',
      userSelect: 'none',
      WebkitTouchCallout: 'none',
    },
  },
});

const sectionMotionDuration = '200ms';
const sectionMotion = `${sectionMotionDuration} ease-in-out`;
const sectionMotionMedia = '(prefers-reduced-motion: no-preference)';

export const mobileActivitySectionList = style({ gap: vars.spacing.xs });
globalStyle(`${mobileActivitySectionList} > ${activityBlockItem}`, {
  rowGap: vars.spacing.none,
});
globalStyle(
  `${mobileActivitySectionList} > ${activityBlockItem}[data-drop-position=before]::before`,
  { insetBlockStart: `calc(-1 * ${vars.spacing.xs} / 2 - 1px)` },
);
globalStyle(
  `${mobileActivitySectionList} > ${activityBlockItem}[data-drop-position=after]::after`,
  { insetBlockEnd: `calc(-1 * ${vars.spacing.xs} / 2 - 1px)` },
);
globalStyle(`${activityBlockItem}[data-mobile-section-dragging]`, {
  opacity: 0.4,
});

export const mobileActivitySectionHeading = style({
  alignItems: 'center',
  gap: vars.spacing['2xs'],
  margin: 0,
  paddingBlock: vars.spacing.xs,
  paddingInline: `calc(${vars.spacing.xs} + ${vars.spacing['3xs']})`,
  borderRadius: vars.radius.md,
  backgroundColor: color.bg.hover,
});

export const mobileActivitySectionToggle = style({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  inlineSize: vars.spacing.md,
  blockSize: vars.spacing.md,
  color: color.icon.default,
  cursor: 'pointer',
  selectors: {
    '&[aria-expanded=false]': { transform: 'rotate(-90deg)' },
  },
  '@media': {
    [sectionMotionMedia]: { transition: `transform ${sectionMotion}` },
  },
});

export const mobileActivitySectionPanel = style({
  display: 'grid',
  gridTemplateRows: '1fr',
  visibility: 'visible',
  selectors: {
    '&[data-collapsed]': { gridTemplateRows: '0fr', visibility: 'hidden' },
  },
  '@media': {
    [sectionMotionMedia]: {
      transition: `grid-template-rows ${sectionMotion}, visibility 0s`,
      selectors: {
        '&[data-collapsed]': {
          transitionDelay: `0s, ${sectionMotionDuration}`,
        },
      },
    },
  },
});

export const mobileActivitySectionClip = style({
  minBlockSize: 0,
  overflow: 'hidden',
});

globalStyle(`${mobileActivitySectionClip} > div`, {
  marginBlockStart: vars.spacing.xs,
});

globalStyle(`${mobileActivitySectionHeading} > h6`, { flex: '1 1 auto' });
globalStyle(`${mobileActivitySectionHeading} > span[data-empty]`, {
  color: color.text.default,
});
globalStyle(
  `${mobileActivitySectionHeading}[data-section-collapsed] > :is(h6, span)`,
  {
    fontWeight: typography.body.body2.regular.weight,
  },
);
export const activityEmptyMenu = style({ inlineSize: '100%' });

export const activityEmptySections = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: vars.spacing.xl,
  paddingBlock: vars.spacing.xl,
});

export const activityEmptySectionButton = style({
  border: `1px solid ${color.border.divider}`,
  borderRadius: vars.radius.sm,
  backgroundColor: color.bg.default,
  padding: `calc(${vars.spacing.xs} - ${vars.spacing['3xs']}) ${vars.spacing.sm}`,
  color: color.text.default,
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.bg.hover },
  },
});

export const activityEmptyAddBox = style({
  display: 'flex',
  alignItems: 'center',
  columnGap: vars.spacing['2xs'],
  boxSizing: 'border-box',
  inlineSize: '100%',
  blockSize: '3.625rem',
  border: `1px solid ${color.border.placeholder}`,
  borderRadius: vars.radius.lg,
  backgroundColor: color.bg.default,
  padding: vars.spacing.md,
  color: color.text.placeholder,
  textAlign: 'start',
  cursor: 'pointer',
  transition: 'background-color 120ms ease-out',
  '@media': {
    '(hover: hover)': {
      selectors: { '&:hover': { backgroundColor: color.bg.hover } },
    },
  },
});

export const activityBlockMenu = style({
  position: 'absolute',
  insetBlockStart: `calc((1lh - ${vars.spacing.lg}) / 2)`,
  insetInlineStart: `calc(-1 * (${vars.spacing.sm} + ${vars.spacing['3xs']}))`,
  selectors: {
    [`${activitySectionHeading} > &`]: {
      insetInlineStart: `calc(-1 * ${vars.spacing.lg})`,
    },
    [`${mobileActivitySectionHeading} > &`]: {
      position: 'relative',
      inset: 'auto',
      order: 1,
    },
  },
  '@media': {
    '(width < 48rem), (hover: none) and (pointer: coarse)': {
      selectors: {
        [`${activityListExample} ${activityBlockRow}:not([data-section-heading]) > &`]:
          { display: 'none' },
      },
    },
  },
});

export const activityBlockDragHandle = style({
  inlineSize: vars.spacing.lg,
  blockSize: vars.spacing.lg,
  display: 'grid',
  placeItems: 'center',
  zIndex: 1,
  color: color.text.default,
  borderRadius: vars.radius.xs,
  cursor: 'grab',
  opacity: 0,
  userSelect: 'none',
  selectors: {
    '&:focus-visible': {
      opacity: 1,
      outline: 'none',
    },
    '&[aria-expanded=true]': { opacity: 1 },
    '&:active': { cursor: 'grabbing' },
  },
  '@media': {
    '(hover: none)': { opacity: 1 },
    '(width < 48rem)': {
      selectors: {
        [`${activitySectionList} ${activitySectionHeading}:not([data-dragging]) > ${activityBlockMenu} > &`]:
          { opacity: 1 },
      },
    },
    '(hover: hover)': {
      selectors: {
        [`${activityBlockRow}:not([data-dragging]):hover > ${activityBlockMenu} > &`]:
          {
            opacity: 1,
          },
        [`${activityBlockItem}[data-activity-section]:hover > ${activitySectionHeading}:not([data-dragging]) > ${activityBlockMenu} > &`]:
          {
            opacity: 1,
          },
        '&:hover': { backgroundColor: color.bg.unselected },
      },
    },
  },
});

export const activityBlockDragPreview = style({
  position: 'fixed',
  marginInline: 0,
  backgroundColor: color.bg.secondary,
  pointerEvents: 'none',
  zIndex: 300,
});

export const activityBlockDisplay = style({
  flex: '1 1 0%',
  minInlineSize: 0,
  color: color.text.default,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  cursor: 'text',
  selectors: {
    '&[data-empty]': { color: color.text.placeholder },
  },
});

globalStyle(`${activityBlockRow} > textarea:focus`, {
  outline: 'none',
});

globalStyle(`${activityBlockRow} > textarea:focus::placeholder`, {
  color: 'color-mix(in oklab, currentColor 50%, transparent)',
});

globalStyle(
  `${activityBlockRow}[data-dragging] > :is(textarea, h6, ${activityBlockDisplay})`,
  {
    color: color.text.placeholder,
  },
);

globalStyle(
  `${activityBlockRow}[data-dragging] > ${activityBlockMenu} > ${activityBlockDragHandle}`,
  {
    opacity: 0,
    backgroundColor: 'transparent',
    pointerEvents: 'none',
  },
);

globalStyle(`${activityBlockMenu} > [role=tooltip]::before`, {
  height: `calc(${vars.spacing.xs} - ${vars.spacing['3xs']})`,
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
