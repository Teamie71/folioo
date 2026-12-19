import { color, radius } from '@bud-design/tokens';

export const fileExamplePanel = `min-w-0 overflow-hidden border ${radius.xl} ${color.bg.default} ${color.border.divider}`;
// FO-239 토큰 예외. BUD bg 클래스에 구분선 역할이 없어 1px 그리드 셀 경계는 border.divider를 사용한다.
export const fileExampleGrid =
  'grid gap-px bg-[var(--bud-color-border-divider)]';
export const fileExampleCell = `min-w-0 p-4 sm:p-6 ${color.bg.default}`;
export const fileExampleHeading = `border-b pb-3 ${color.border.divider}`;
