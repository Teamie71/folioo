import { vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

/**
 * Figma ActionMenu (14872:768). 행 세트: ActionMenu Item(Density · State · Submenu).
 * Compact는 경험 메뉴, Regular는 상단 프로필 메뉴. 모션은 아직 없다.
 */

const typo = (token: {
  size: string;
  weight: string;
  lineHeight: string;
  letterSpacing: string;
}) => ({
  fontSize: token.size,
  fontWeight: token.weight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});

/** 트리거를 감싸는 상자. 메뉴는 화면 기준(fixed)으로 띄운다. */
export const root = style({
  '@layer': { [componentLayer]: { display: 'inline-flex', position: 'relative' } },
});

/** 제목 + 패널. 제목과 패널 간격 spacing-2xs. */
export const surface = style({
  '@layer': {
    [componentLayer]: {
      position: 'fixed',
      zIndex: 60,
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing['2xs'],
      width: 'max-content',
      fontFamily: `${vars.typography.font.default}, sans-serif`,
    },
  },
});

/** 제목: caption1 regular · color/text/secondary. */
export const title = style({
  '@layer': {
    [componentLayer]: {
      ...typo(vars.typography.caption.caption1.regular),
      color: vars.color.text.secondary,
    },
  },
});

/**
 * 패널: color/bg/default · radius-md.
 * Compact 최소 너비 120 · shadow/chatCard, Regular 최소 너비 180 · 테두리 1px color/border/divider · shadow/dropdown.
 * 화면보다 길면 패널 안에서 스크롤한다(--bud-action-menu-max-height).
 */
export const panel = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      boxSizing: 'border-box',
      position: 'relative',
      maxHeight: 'var(--bud-action-menu-max-height, none)',
      overflowX: 'hidden',
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      borderRadius: vars.radius.md,
      background: vars.color.bg.default,
      outline: 'none',
      selectors: {
        '&[data-density="compact"]': { minWidth: 120, boxShadow: vars.shadow.chatCard },
        '&[data-density="regular"]': {
          minWidth: 180,
          border: `1px solid ${vars.color.border.divider}`,
          boxShadow: vars.shadow.dropdown,
        },
      },
    },
  },
});

/**
 * 행: body2 regular · color/text/default. Compact 좌우 spacing-xs · 상하 spacing-2xs(행 32),
 * Regular 좌우 spacing-lg · 상하 spacing-sm(행 48). Compact만 행 사이 구분선 color/border/divider.
 * Hover · 키보드 포커스 · 하위 메뉴 열림은 color/bg/hover.
 */
export const item = style({
  '@layer': {
    [componentLayer]: {
      all: 'unset',
      boxSizing: 'border-box',
      display: 'flex',
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: vars.spacing.xs,
      width: '100%',
      background: vars.color.bg.default,
      color: vars.color.text.default,
      cursor: 'pointer',
      userSelect: 'none',
      whiteSpace: 'nowrap',
      textAlign: 'left',
      ...typo(vars.typography.body.body2.regular),
      selectors: {
        [`${panel}[data-density="compact"] &`]: {
          paddingBlock: vars.spacing['2xs'],
          paddingInline: vars.spacing.xs,
        },
        // Figma처럼 구분선을 행 높이(32) 안쪽에 그린다.
        [`${panel}[data-density="compact"] &:not(:last-child)`]: {
          boxShadow: `inset 0 -1px 0 ${vars.color.border.divider}`,
        },
        [`${panel}[data-density="regular"] &`]: {
          paddingBlock: vars.spacing.sm,
          paddingInline: vars.spacing.lg,
        },
        '&:focus, &[aria-expanded="true"]': { background: vars.color.bg.hover },
      },
    },
  },
});

/** 하위 메뉴 꺾쇠: 16 · color/icon/default. */
export const chevron = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
      width: 16,
      height: 16,
      color: vars.color.icon.default,
    },
  },
});
