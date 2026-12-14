import { vars } from '@bud-design/tokens';
import { createContainer, style } from '@vanilla-extract/css';

const { spacing, radius } = vars;
const container = createContainer('recommendationResultExamples');
const wide = `${container} (min-width: 40rem)`;

export const root = style({
  containerType: 'inline-size',
  containerName: container,
});

export const groups = style({
  display: 'grid',
  gap: `calc(${spacing.xl} + ${spacing['2xs']})`,
  '@container': { [wide]: { gap: spacing.sm } },
});

export const group = style({
  display: 'grid',
  minInlineSize: 0,
  gap: spacing.md,
});
export const details = style({ display: 'grid', gap: spacing.md });
export const detail = style({ display: 'grid', gap: spacing['2xs'] });

const artwork = style({
  display: 'block',
  borderRadius: radius.md,
  // Figma 15082:3774 · 15082:3792의 예시 자리표시자.
  backgroundColor: '#d9d9d9',
});
const jobArtworkSize = `calc(${spacing['3xl']} + ${spacing['2xs']})`;

export const jobArtwork = style([
  artwork,
  { inlineSize: jobArtworkSize, blockSize: jobArtworkSize },
]);
export const companyArtwork = style([
  artwork,
  {
    inlineSize: spacing['3xl'],
    blockSize: spacing['3xl'],
    // 기업 형태명은 40px 자리표시자 끝에서 13px 떨어져 있다.
    marginInlineEnd: '1px',
  },
]);

export const detailList = style({
  maxInlineSize: '19rem',
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

export const tip = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: spacing['2xs'],
  '@container': { [wide]: { paddingInlineEnd: spacing.xs } },
});

export const tipIcon = style({
  inlineSize: spacing.md,
  blockSize: spacing.md,
  flex: 'none',
  marginBlockStart: '3px',
  // Figma 15082:3799의 노란색에 대응하는 아이콘 토큰이 없다.
  color: '#ffca57',
});

// PC 시안의 기업 예시는 같은 줄 수에서 더 긴 자리표시 문구를 사용한다.
export const wideCopy = style({
  display: 'none',
  '@container': { [wide]: { display: 'inline' } },
});
