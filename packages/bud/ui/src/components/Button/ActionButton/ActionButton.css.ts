import { vars } from '@bud-design/tokens';
import { createVar, style, styleVariants } from '@vanilla-extract/css';
import { hoverTiming } from '../../../interactions/Hover/Hover.css';
import { componentLayer } from '../../../layers.css';
import { pressTransition, pressable } from '../../../interactions/Press/Press.css';

/**
 * 그림자 임시 값 (FO-221).
 * 그림자 토큰 정리(FO-210) 후 한 번에 교체한다. `TODO(bud-shadow)`로 검색한다.
 */
// TODO(bud-shadow): Elevated 기본 그림자 (Figma 0 0 8 #000 15%)
const elevatedShadow = `0 0 8px 0 ${vars.shadowColor.default}`;
// TODO(bud-shadow): Elevated Hover·Pressed 그림자 (Figma 0 4 20 #000 15%)
const elevatedRaisedShadow = `0 4px 20px 0 ${vars.shadowColor.default}`;

const iconColor = createVar();

/** Figma의 테두리는 안쪽 선이다. 1px 테두리만큼 패딩을 줄여 높이를 시안과 맞춘다. */
const borderWidth = '1px';
const insetPadding = (y: string, x: string) =>
  `calc(${y} - ${borderWidth}) calc(${x} - ${borderWidth})`;

const interactive = '&:not([aria-disabled="true"]):not([aria-busy="true"])';
const hover = `${interactive}:hover`;
const pressed = `${interactive}:active`;

const colorTransition = (property: string) => `${property} ${hoverTiming}`;

export const root = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: 'currentColor' },
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        margin: 0,
        border: `${borderWidth} solid transparent`,
        fontFamily: `${vars.typography.font.default}, sans-serif`,
        textAlign: 'center',
        textDecoration: 'none',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: [
          ...['background-color', 'color', 'border-color', 'box-shadow'].map(colorTransition),
          pressTransition,
        ].join(', '),
        selectors: {
          // 버튼 바깥 2px 간격 + 1.5px 링. 링 모서리는 버튼 radius를 따라 커진다.
          '&:focus-visible': {
            outline: `1.5px solid ${vars.color.border.primary}`,
            outlineOffset: 2,
          },
          '&[aria-disabled="true"], &[aria-busy="true"]': {
            cursor: 'not-allowed',
            background: vars.color.bg.unactive,
            borderColor: 'transparent',
            boxShadow: 'none',
            color: vars.color.text.inverse,
            vars: { [iconColor]: vars.color.icon.inverse },
          },
          '&[aria-busy="true"]': {
            cursor: 'progress',
          },
        },
      },
    },
  },
]);

export const width = styleVariants({
  hug: {},
  fill: { '@layer': { [componentLayer]: { display: 'flex', width: '100%' } } },
});

const typography = (token: {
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

export const size = styleVariants({
  xs: {
    '@layer': {
      [componentLayer]: {
        // Figma: 좌우 xs (8) · 상하 2xs (4) · 높이 29
        padding: insetPadding(vars.spacing['2xs'], vars.spacing.xs),
        borderRadius: vars.radius.sm,
        // Figma 컴포넌트: 아이콘·라벨 간격 spacing-xs (8)
        gap: vars.spacing.xs,
        ...typography(vars.typography.caption.caption1.regular),
      },
    },
  },
  s: {
    '@layer': {
      [componentLayer]: {
        // Figma: 좌우 sm (12) · 상하 xs (8)
        padding: insetPadding(vars.spacing.xs, vars.spacing.sm),
        borderRadius: vars.radius.full,
        // Figma 컴포넌트: 아이콘·라벨 간격 spacing-xs (8)
        gap: vars.spacing.xs,
        ...typography(vars.typography.caption.caption1.regular),
      },
    },
  },
  m: {
    '@layer': {
      [componentLayer]: {
        padding: insetPadding(vars.spacing.xs, vars.spacing.sm),
        borderRadius: vars.radius.sm,
        // Figma: 아이콘 spacing-lg (20) · 간격 spacing-2xs (4)
        gap: vars.spacing['2xs'],
        ...typography(vars.typography.body.body2.regular),
      },
    },
  },
  l: {
    '@layer': {
      [componentLayer]: {
        padding: insetPadding(vars.spacing.sm, vars.spacing['2xl']),
        borderRadius: vars.radius.full,
        // 앞 아이콘 뒤 간격 sm, 라벨 뒤 아이콘 간격 xs
        gap: vars.spacing.xs,
        ...typography(vars.typography.body.body2.bold),
      },
    },
  },
  xl: {
    '@layer': {
      [componentLayer]: {
        padding: insetPadding(vars.spacing.lg, vars.spacing['2xl']),
        borderRadius: vars.radius.full,
        gap: vars.spacing.xs,
        ...typography(vars.typography.header.h5),
      },
    },
  },
  modal: {
    '@layer': {
      [componentLayer]: {
        // Figma: 좌우 md (16) · 상하 xs (8)
        padding: insetPadding(vars.spacing.xs, vars.spacing.md),
        borderRadius: vars.radius.md,
        gap: vars.spacing.xs,
        ...typography(vars.typography.body.body2.regular),
      },
    },
  },
});

/** L 크기의 앞 아이콘은 라벨과 sm 간격을 둔다. */
export const leadingGapL = style({
  '@layer': { [componentLayer]: { marginRight: `calc(${vars.spacing.sm} - ${vars.spacing.xs})` } },
});

/** XS 크기의 뒤 방향 아이콘(16px ChevronRightIcon, 좌우 6px 광학 여백)을 보정해 시안(8px·총 폭 53px)과 맞춘다. */
export const trailingGapXs = style({
  '@layer': {
    [componentLayer]: {
      marginInline: `calc(-1 * (${vars.spacing['2xs']} + ${vars.spacing['3xs']}))`,
    },
  },
});

/** Modal 크기의 Primary 라벨은 semibold */
export const modalPrimaryLabel = style({
  '@layer': { [componentLayer]: { fontWeight: vars.typography.body.body2.semibold.weight } },
});

export const variant = styleVariants({
  primary: {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: vars.color.icon.inverse },
        background: vars.color.bg.primary,
        color: vars.color.text.inverse,
        selectors: {
          [hover]: { background: vars.color.bg.primaryHover },
          [pressed]: { background: vars.color.bg.primaryPressed },
        },
      },
    },
  },
  brandOutline: {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: vars.color.icon.primary },
        background: vars.color.bg.secondary,
        borderColor: vars.color.border.primary,
        color: vars.color.text.selected,
        selectors: {
          [hover]: { background: vars.color.bg.secondaryHover },
          [pressed]: { background: vars.color.bg.secondaryPressed },
        },
      },
    },
  },
  neutralOutline: {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: vars.color.icon.default },
        background: vars.color.bg.default,
        borderColor: vars.color.border.button,
        color: vars.color.text.default,
        selectors: {
          [hover]: { background: vars.color.bg.hover },
          [pressed]: { background: vars.color.bg.pressed },
          // Loading 중에도 테두리를 유지한다. 단, XS Loading(Figma 80:536)은 테두리 없이 bg/unactive로 채운다.
          '&[aria-busy="true"]': { borderColor: vars.color.border.button },
          [`${size.xs}&[aria-busy="true"]`]: { borderColor: 'transparent' },
        },
      },
    },
  },
  ghost: {
    '@layer': {
      [componentLayer]: {
        background: 'transparent',
        color: vars.color.text.secondary,
        selectors: {
          [hover]: { color: vars.color.text.default },
          [pressed]: { color: vars.color.text.default },
          // 텍스트형은 비활성일 때도 채우지 않는다. 투명 배경에 unactive 글자색만 바꾼다.
          '&[aria-disabled="true"], &[aria-busy="true"]': {
            background: 'transparent',
            color: vars.color.text.unactive,
            vars: { [iconColor]: vars.color.text.unactive },
          },
        },
      },
    },
  },
  elevated: {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: vars.color.icon.primary },
        background: vars.color.bg.default,
        color: vars.color.text.default,
        boxShadow: elevatedShadow,
        selectors: {
          [hover]: { boxShadow: elevatedRaisedShadow },
          [pressed]: { background: vars.color.bg.hover, boxShadow: elevatedRaisedShadow },
        },
      },
    },
  },
  gradient: {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: vars.color.icon.inverse },
        background: `linear-gradient(180deg, ${vars.color.gradient.top} 0%, ${vars.color.gradient.bottom} 100%)`,
        // 투명 테두리 아래까지 한 장으로 칠한다. 기본값(padding-box)이면 그라데이션이 반복되어
        // 위쪽 1px에 아래쪽 진한 색이 비친다.
        backgroundOrigin: 'border-box',
        backgroundRepeat: 'no-repeat',
        color: vars.color.text.inverse,
        selectors: {
          [hover]: { background: vars.color.bg.primary },
          [pressed]: { background: vars.color.bg.primaryPressed },
        },
      },
    },
  },
  criticalSubtle: {
    '@layer': {
      [componentLayer]: {
        background: vars.color.bg.errorLight,
        borderColor: vars.color.border.button,
        color: vars.color.text.default,
      },
    },
  },
});

export const label = style({
  '@layer': { [componentLayer]: { display: 'inline-block' } },
});

/**
 * XS·S·M·Modal의 Loading은 라벨 자리를 유지한 채 숨기고 스피너를 가운데 둔다.
 * 접근성 이름이 남도록 visibility 대신 opacity를 쓴다.
 */
export const labelHidden = style({
  '@layer': { [componentLayer]: { opacity: 0 } },
});

export const icon = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      color: iconColor,
    },
  },
});

export const iconSize = styleVariants({
  // XS·S의 방향 아이콘은 기존 SVG 크기를 그대로 쓴다.
  xs: {},
  s: {},
  m: { '@layer': { [componentLayer]: { width: vars.spacing.lg, height: vars.spacing.lg } } },
  l: { '@layer': { [componentLayer]: { width: vars.spacing.xl, height: vars.spacing.xl } } },
  xl: { '@layer': { [componentLayer]: { width: vars.spacing.xl, height: vars.spacing.xl } } },
  modal: { '@layer': { [componentLayer]: { width: vars.spacing.xl, height: vars.spacing.xl } } },
});

/**
 * L·XL에서 앞 아이콘 없이 Loading이 되면 스피너와 간격만큼 너비가 늘어난다.
 * 스피너와 라벨을 양쪽 패딩으로 절반씩 당겨 기존 너비를 유지한다.
 */
const loadingShiftL = `calc((${vars.spacing.xl} + ${vars.spacing.sm}) / -2)`;
const loadingShiftXL = `calc((${vars.spacing.xl} + ${vars.spacing.xs}) / -2)`;

export const spinnerPullStart = styleVariants({
  l: { '@layer': { [componentLayer]: { marginLeft: loadingShiftL } } },
  xl: { '@layer': { [componentLayer]: { marginLeft: loadingShiftXL } } },
});

/** 맨 끝 요소(라벨 또는 뒤 아이콘)를 오른쪽 패딩 쪽으로 당긴다. */
export const contentPullEnd = styleVariants({
  l: { '@layer': { [componentLayer]: { marginRight: loadingShiftL } } },
  xl: { '@layer': { [componentLayer]: { marginRight: loadingShiftXL } } },
});

/** XS·S·M·Modal Loading: 숨긴 라벨 위 가운데에 스피너를 둔다. */
export const spinnerCentered = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: 0,
      margin: 'auto',
      width: 'fit-content',
      height: 'fit-content',
    },
  },
});
