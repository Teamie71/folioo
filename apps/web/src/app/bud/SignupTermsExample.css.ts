import { vars } from '@bud-design/tokens';
import { createContainer, globalStyle, style } from '@vanilla-extract/css';

const { color, radius, spacing, typography } = vars;
const container = createContainer('signupTermsExample');
const wide = `${container} (min-width: 40rem)`;
const trackWidth = `calc(${spacing.xs} - ${spacing['3xs']})`;

export const root = style({
  containerType: 'inline-size',
  containerName: container,
});

export const stack = style({ display: 'grid', gap: spacing.lg });

export const agreeAll = style({
  display: 'grid',
  justifyItems: 'start',
  borderRadius: radius.lg,
  backgroundColor: color.bg.secondary,
  padding: `${spacing.md} ${spacing.sm}`,
  '@container': { [wide]: { paddingInline: spacing.lg } },
});

export const agreeAllText = style({
  // 가입 약관의 검정 라벨에 대응하는 텍스트 토큰이 없다.
  color: '#000000',
  '@container': {
    [wide]: {
      fontSize: typography.header.h4.size,
      lineHeight: typography.header.h4.lineHeight,
    },
  },
});

export const documentFrame = style({
  borderRadius: radius.xl,
  backgroundColor: color.bg.default,
  boxShadow: `inset 0 0 0 1px ${color.border.divider}`,
  paddingInlineEnd: spacing.xs,
  '@container': {
    [wide]: {
      borderRadius: radius['2xl'],
      paddingInlineEnd: spacing.sm,
    },
  },
});

export const documentScroll = style({
  maxBlockSize: '22.6875rem',
  overflowY: 'auto',
  overscrollBehaviorY: 'contain',
  padding: `${spacing.md} ${spacing.xs} ${spacing.md} ${spacing.md}`,
  borderRadius: 'inherit',
  selectors: {
    '&:focus-visible': {
      outline: `1.5px solid ${color.border.focus}`,
      outlineOffset: `calc(-1 * ${spacing['3xs']})`,
    },
  },
  '@container': {
    [wide]: {
      maxBlockSize: '20.875rem',
      paddingBlock: spacing.lg,
      paddingInlineStart: spacing.lg,
    },
  },
  '@supports': {
    'not selector(::-webkit-scrollbar)': {
      scrollbarWidth: 'thin',
      scrollbarColor: '#9ea4a9 transparent',
    },
  },
});

globalStyle(`${documentScroll}::-webkit-scrollbar`, { width: trackWidth });
globalStyle(`${documentScroll}::-webkit-scrollbar-track`, {
  marginBlock: spacing.md,
});
// Figma 15088:4493 · 15088:4218의 스크롤 손잡이 색이다.
globalStyle(`${documentScroll}::-webkit-scrollbar-thumb`, {
  borderRadius: radius.full,
  backgroundColor: '#9ea4a9',
});

export const articles = style({
  display: 'grid',
  gap: spacing.lg,
  color: color.text.default,
  fontSize: typography.caption.caption1.regular.size,
  fontWeight: typography.caption.caption1.regular.weight,
  lineHeight: typography.caption.caption1.regular.lineHeight,
  '@container': {
    [wide]: {
      gap: spacing['3xl'],
      fontSize: typography.body.body1.regular.size,
      lineHeight: typography.body.body1.regular.lineHeight,
    },
  },
});

export const articleTitle = style({
  fontWeight: typography.caption.caption1.semibold.weight,
  '@container': {
    [wide]: {
      fontSize: typography.header.h4.size,
      fontWeight: typography.header.h4.weight,
      lineHeight: typography.header.h4.lineHeight,
    },
  },
});

export const numbered = style({
  listStyle: 'decimal',
  paddingInlineStart: '1.25em',
});
export const bulleted = style({
  listStyle: 'disc',
  paddingInlineStart: '1.25em',
});
