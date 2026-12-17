import { text, vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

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
  flexDirection: 'column',
  gap: vars.spacing['2xs'],
});

export const viewportGroup = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.lg,
  minWidth: 0,
});

export const viewportFrame = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.sm,
  minWidth: 0,
  padding: vars.spacing.md,
  borderRadius: vars.radius.md,
  backgroundColor: vars.color.bg.subtle,
});

export const viewportLabel = style([
  text.caption.caption1.semibold,
  {
    color: vars.color.text.secondary,
  },
]);

export const mobileFrame = style({
  width: '100%',
  maxWidth: '26.5rem', // 내부 모바일 시안 카드가 실제 360px 폭을 확보하도록 외부 여백 포함
  boxSizing: 'border-box',
});

export const unbuiltSlot = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.sm,
  minWidth: 0,
  padding: vars.spacing.md,
  borderRadius: vars.radius.md,
  border: `1px dashed ${vars.color.border.placeholder}`,
  backgroundColor: vars.color.bg.default,
});

export const unbuiltSlotHeader = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: vars.spacing.xs,
});

// 1. 랜딩 경험 정리 기능 소개 & 맵·리스트 배치 (14973:439, 14973:683)
export const featurePcGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: vars.spacing.xl,
  minWidth: 0,
});

export const featureMobileStack = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.lg,
  minWidth: 0,
});

export const featureCardBodyPc = style({
  display: 'flex',
  flexDirection: 'column',
  gap: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`, // 28px
  minWidth: 0,
});

export const featureCardBodyMobile = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.lg, // 20px
  minWidth: 0,
});

export const featureCopy = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.xs,
});

export const featureTitlePc = style([
  text.header.h2,
  { color: vars.color.text.primary, margin: 0 },
]);

export const featureDescPc = style([
  text.body.body1.regular,
  { color: vars.color.text.default, margin: 0 },
]);

export const featureTitleMobile = style([
  text.header.h5,
  { color: vars.color.text.primary, margin: 0, whiteSpace: 'pre-line' },
]);

export const featureDescMobile = style([
  text.caption.caption1.regular,
  { color: vars.color.text.default, margin: 0, whiteSpace: 'pre-line' },
]);

export const featureMediaClip = style({
  overflow: 'hidden',
  borderRadius: vars.radius.lg,
});

export const featureMediaPairPc = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`, // 28px
});

export const featureMediaPairMobile = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.sm, // 12px
});

// 2. 랜딩 첨삭 How It Works (14973:902, 14973:1062)
export const hiwPcRoot = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: '100%',
  maxWidth: '66rem',
  marginInline: 'auto',
});

export const hiwPcHeading = style([
  text.header.h4,
  {
    color: vars.color.text.secondary,
    textAlign: 'center',
    margin: 0,
    marginBottom: vars.spacing['2xl'],
  },
]);

export const hiwTabsWrap = style({
  width: '100%',
});

export const hiwPcDescription = style([
  text.body.body1.regular,
  {
    color: vars.color.text.default,
    textAlign: 'center',
    maxWidth: '37.5rem',
    minHeight: '3.375rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: 0,
    marginBlock: vars.spacing['3xl'], // 위아래 둘 다 spacing-3xl (40px)
    wordBreak: 'keep-all',
  },
]);

export const hiwPcStage = style({
  display: 'grid',
  gridTemplateColumns: '2.75rem minmax(0, 1fr) 2.75rem',
  alignItems: 'center',
  gap: vars.spacing.lg,
  width: '100%',
});

export const hiwArrowSlot = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});

export const hiwTrack = style({
  display: 'flex',
  width: '100%',
  overflowX: 'auto',
  scrollSnapType: 'x mandatory',
  scrollbarWidth: 'none',
  selectors: {
    '&::-webkit-scrollbar': {
      display: 'none',
    },
  },
});

export const hiwSlide = style({
  width: '100%',
  flexShrink: 0,
  scrollSnapAlign: 'start',
});

// Figma 14973:1062 페이지 이동 화살표 (PC 44×44, Mobile 28×28)
export const hiwArrowButton = style({
  borderRadius: vars.radius.full,
  selectors: {
    '&:focus-visible': {
      outline: `2px solid ${vars.color.border.focus}`,
      outlineOffset: vars.spacing['3xs'],
    },
  },
});

export const hiwArrowCircle = styleVariants({
  desktop: {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: '2.75rem', // 44px
    height: '2.75rem',
    borderRadius: vars.radius.full,
    border: '1px solid #F2F2F2',
    background:
      'linear-gradient(135deg, rgba(255, 255, 255, 0.85), rgba(242, 242, 242, 0.6))',
    boxShadow: `0 2px 4px ${vars.shadowColor.overlay}`,
    color: vars.color.icon.primary,
  },
  mobile: {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: '1.75rem', // 28px
    height: '1.75rem',
    borderRadius: vars.radius.full,
    border: '1px solid #F2F2F2',
    background:
      'linear-gradient(135deg, rgba(255, 255, 255, 0.85), rgba(242, 242, 242, 0.6))',
    boxShadow: `0 2px 4px ${vars.shadowColor.overlay}`,
    color: vars.color.icon.primary,
  },
});

export const hiwArrowPrev = style({});

globalStyle(`${hiwArrowPrev} svg`, {
  transform: 'scaleX(-1)',
});

globalStyle(`${hiwArrowCircle.desktop} svg`, {
  width: '0.625rem',
  height: '1.375rem',
});

globalStyle(`${hiwArrowCircle.mobile} svg`, {
  width: '0.4375rem',
  height: '0.875rem',
});

// How It Works 모바일 카드 (14973:1234 · 360px)
export const hiwMobileRoot = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: '100%',
  maxWidth: '22.5rem', // 360px 모바일 카드
  marginInline: 'auto',
  paddingBlock: vars.spacing.xl,
  paddingInline: vars.spacing.xs,
  boxSizing: 'border-box',
  backgroundColor: vars.color.bg.default,
  borderRadius: vars.radius.md,
});

export const hiwMobileHeading = style([
  text.caption.caption1.bold,
  {
    color: vars.color.text.secondary,
    textAlign: 'center',
    margin: 0,
    marginBottom: vars.spacing.md,
  },
]);

export const hiwMobileStepRow = style({
  display: 'grid',
  gridTemplateColumns: '1.75rem minmax(0, 1fr) 1.75rem',
  alignItems: 'center',
  gap: vars.spacing.sm,
  width: '100%',
  marginTop: vars.spacing.lg,
  marginBottom: vars.spacing.lg,
});

export const hiwMobileStepTitle = style([
  text.header.h5,
  {
    color: vars.color.text.primary,
    textAlign: 'center',
    margin: 0,
  },
]);

export const hiwMobileDescription = style([
  text.caption.caption1.regular,
  {
    color: vars.color.text.default,
    textAlign: 'center',
    margin: 0,
    marginTop: vars.spacing.lg,
    minHeight: '3.25rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    wordBreak: 'keep-all',
  },
]);

// 4. 직무 추천 결과 시연 (14974:718)
export const recommendationResultPc = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.sm,
  width: '100%',
  maxWidth: '46.625rem', // 746px
  padding: vars.spacing.md,
  backgroundColor: vars.color.bg.default,
  borderRadius: vars.radius.md,
  boxSizing: 'border-box',
});

export const recommendationResultMobile = style({
  display: 'flex',
  flexDirection: 'column',
  gap: vars.spacing.sm,
  width: '100%',
  maxWidth: '20.5rem', // 328px
  padding: vars.spacing.sm,
  backgroundColor: vars.color.bg.default,
  borderRadius: vars.radius.md,
  boxSizing: 'border-box',
});
