import { vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

/**
 * Figma SelectDropdown (14871:272). 세트: SelectDropdown(Default · Open · Disabled · Invalid) · option.
 * 트리거는 입력란이라 Hover · 눌림 모션이 없다. 열려도 테두리는 그대로고 화살표 방향만 바뀐다.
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

const focusRing = { outline: `1.5px solid ${vars.color.border.focus}`, outlineOffset: 2 };

export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.sm,
      width: '100%',
      minWidth: 0,
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      color: vars.color.text.default,
    },
  },
});

/** 라벨: body2 semibold(Figma Open 변형 기준). */
export const label = style({
  '@layer': {
    [componentLayer]: {
      ...typo(vars.typography.body.body2.semibold),
      color: vars.color.text.default,
    },
  },
});

export const requiredMark = style({
  '@layer': {
    [componentLayer]: { marginLeft: vars.spacing['3xs'], color: vars.color.text.error },
  },
});

/** 트리거와 패널의 기준 상자. 패널은 트리거 너비를 그대로 쓴다. */
export const field = style({
  '@layer': { [componentLayer]: { position: 'relative' } },
});

/**
 * 트리거: 좌우 spacing-lg · 상하 spacing-sm · radius-md, 테두리 color/border/placeholder.
 * Invalid는 테두리만 color/text/error, Disabled는 bg/subtle · border/divider.
 */
export const trigger = style({
  '@layer': {
    [componentLayer]: {
      all: 'unset',
      boxSizing: 'border-box',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: vars.spacing.xs,
      width: '100%',
      paddingBlock: vars.spacing.sm,
      paddingInline: vars.spacing.lg,
      borderRadius: vars.radius.md,
      border: `1px solid ${vars.color.border.placeholder}`,
      background: vars.color.bg.default,
      color: vars.color.text.default,
      cursor: 'pointer',
      ...typo(vars.typography.body.body2.regular),
      selectors: {
        '&:focus-visible': focusRing,
        '&[aria-invalid="true"]': { borderColor: vars.color.text.error },
        '&:disabled': {
          cursor: 'not-allowed',
          background: vars.color.bg.subtle,
          borderColor: vars.color.border.divider,
          color: vars.color.text.unactive,
        },
      },
    },
  },
});

/** 선택 값 또는 안내문. 한 줄로 줄이고 넘치면 말줄임. */
export const value = style({
  '@layer': {
    [componentLayer]: {
      flex: 1,
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      selectors: {
        '&[data-placeholder]': { color: vars.color.text.placeholder },
        [`${trigger}:disabled &`]: { color: vars.color.text.unactive },
      },
    },
  },
});

/** 화살표 24, color/icon/default-hover(Figma 값). 비활성은 color/icon/default. */
export const arrow = style({
  '@layer': {
    [componentLayer]: {
      flexShrink: 0,
      width: 24,
      height: 24,
      color: vars.color.icon.defaultHover,
      selectors: {
        [`${trigger}[aria-expanded="true"] &`]: { rotate: '180deg' },
        [`${trigger}:disabled &`]: { color: vars.color.icon.default },
      },
    },
  },
});

/**
 * 옵션 패널: 트리거와 spacing-sm 간격, radius-md, 테두리 1px color/border/divider, shadow/dropdown.
 * 최대 높이는 화면에 남은 공간(--bud-dropdown-max-height)이고 넘치면 목록 안에서 스크롤한다.
 */
export const panel = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      zIndex: 50,
      left: 0,
      right: 0,
      display: 'flex',
      flexDirection: 'column',
      maxHeight: 'var(--bud-dropdown-max-height, none)',
      boxSizing: 'border-box',
      borderRadius: vars.radius.md,
      border: `1px solid ${vars.color.border.divider}`,
      background: vars.color.bg.default,
      boxShadow: vars.shadow.dropdown,
      overflow: 'hidden',
      selectors: {
        '&[data-side="bottom"]': { top: `calc(100% + ${vars.spacing.sm})` },
        '&[data-side="top"]': { bottom: `calc(100% + ${vars.spacing.sm})` },
      },
    },
  },
});

export const listbox = style({
  '@layer': {
    [componentLayer]: {
      // 옵션 offsetTop을 목록 기준으로 잰다.
      position: 'relative',
      margin: 0,
      padding: 0,
      listStyle: 'none',
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      outline: 'none',
    },
  },
});

/**
 * 옵션 행: 좌우 spacing-lg · 상하 spacing-sm, body2 regular.
 * 강조(마우스 · 방향키)는 color/bg/hover. 선택은 bg/secondary · text/selected · body2 semibold,
 * 선택된 행을 강조하면 bg/secondary-hover.
 */
export const option = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      paddingBlock: vars.spacing.sm,
      paddingInline: vars.spacing.lg,
      background: vars.color.bg.default,
      color: vars.color.text.default,
      cursor: 'pointer',
      userSelect: 'none',
      ...typo(vars.typography.body.body2.regular),
      selectors: {
        '&[data-highlighted]': { background: vars.color.bg.hover },
        '&[aria-selected="true"]': {
          background: vars.color.bg.secondary,
          color: vars.color.text.selected,
          ...typo(vars.typography.body.body2.semibold),
        },
        '&[aria-selected="true"][data-highlighted]': { background: vars.color.bg.secondaryHover },
        '&[aria-disabled="true"]': { color: vars.color.text.unactive, cursor: 'not-allowed' },
      },
    },
  },
});

/** 폼 전송용 숨은 select. */
export const hiddenSelect = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      margin: -1,
      padding: 0,
      border: 0,
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
      opacity: 0,
      pointerEvents: 'none',
    },
  },
});

export const srOnly = hiddenSelect;
