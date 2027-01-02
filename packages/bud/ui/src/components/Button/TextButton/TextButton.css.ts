import { vars } from '@bud-design/tokens';
import { createVar, globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';
import { hoverTiming } from '../../../interactions/Hover/Hover.css';
import {
  pressTransition,
  pressable,
  pressedAttribute,
} from '../../../interactions/Press/Press.css';

/** 아이콘 색. 기본은 라벨 전경을 상속하고, revert preset만 아이콘 토큰을 따로 쓴다. */
const iconColor = createVar();

const interactive = '&:not([aria-disabled="true"]):not([aria-busy="true"])';
const inactive = '&[aria-disabled="true"], &[aria-busy="true"]';

/** 마우스 Hover. hover가 가능한 입력에서만 적용해 터치 후 Hover가 남지 않는다. */
const hoverSelector = `${interactive}:hover`;
/**
 * Pressed. 마우스와 버튼의 Space는 :active, 터치는 pressEvents가 붙이는 속성이다.
 * Enter는 누르는 즉시 실행되고 링크는 키보드로 :active가 되지 않아 눌림 외형이 없다(네이티브 동작).
 */
const pressedSelector = `${interactive}:active, ${interactive}[${pressedAttribute}]`;

/**
 * Figma Pressed는 Hover 외형을 유지한 채 0.95로 줄어든다. 외형은 Hover와 Pressed에 함께 걸고,
 * 크기 변화는 공통 pressable이 맡는다(모션 줄이기 설정에서는 크기만 생략된다).
 */
const onHoverOrPress = (
  rule: Record<string, unknown>,
  selectors: Record<string, unknown> = {},
) => ({
  '@media': { '(hover: hover)': { selectors: { [hoverSelector]: rule } } },
  selectors: { ...selectors, [pressedSelector]: rule },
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

/** 라벨 밑줄 표시 여부. 밑줄은 라벨에만 그어 아이콘과 간격에는 생기지 않는다. */
const underlineLine = createVar();

export const root = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        vars: { [iconColor]: 'currentColor', [underlineLine]: 'none' },
        display: 'inline-flex',
        alignItems: 'center',
        boxSizing: 'border-box',
        margin: 0,
        // Figma: 패딩 spacing-none · radius-none · 아이콘과 라벨 사이 spacing-2xs
        padding: vars.spacing.none,
        border: 0,
        borderRadius: vars.radius.none,
        gap: vars.spacing['2xs'],
        background: 'transparent',
        fontFamily: `${vars.typography.font.default}, sans-serif`,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: `color ${hoverTiming}, background-color ${hoverTiming}, ${pressTransition}`,
        selectors: {
          // ActionButton과 같은 1.5px 링 + 2px 간격. 패딩이 없는 텍스트라 radius-xs로 감싼다.
          '&:focus-visible': {
            outline: `1.5px solid ${vars.color.border.primary}`,
            outlineOffset: 2,
            borderRadius: vars.radius.xs,
          },
          // Disabled·요청 중: 라벨·아이콘 모두 text/unactive. Hover·눌림은 막는다.
          [inactive]: {
            cursor: 'not-allowed',
            color: vars.color.text.unactive,
            vars: { [iconColor]: vars.color.text.unactive },
          },
          '&[aria-busy="true"]': { cursor: 'progress' },
        },
      },
    },
  },
]);

export const label = style({
  '@layer': {
    [componentLayer]: {
      textDecorationLine: underlineLine,
    },
  },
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

/** Figma 크기 토큰: S 아이콘 spacing-sm (12), M 아이콘 spacing-md (16) */
export const iconSize = styleVariants({
  s: { '@layer': { [componentLayer]: { width: vars.spacing.sm, height: vars.spacing.sm } } },
  m: { '@layer': { [componentLayer]: { width: vars.spacing.md, height: vars.spacing.md } } },
});

/**
 * 크기 토큰은 아이콘 프레임 크기다. 아이콘 에셋도 프레임 단위(예: ChevronRightIcon 16)라서
 * 일반 조합은 SVG를 슬롯에 맞춘다. 되돌리기 preset은 슬롯 없이 18 에셋을 그대로 쓴다.
 */
for (const key of ['s', 'm'] as const) {
  globalStyle(`${iconSize[key]} > svg`, {
    '@layer': { [componentLayer]: { width: '100%', height: '100%' } },
  });
}

export const size = styleVariants({
  s: { '@layer': { [componentLayer]: typography(vars.typography.caption.caption1.regular) } },
  m: { '@layer': { [componentLayer]: typography(vars.typography.body.body2.regular) } },
});

/** M Primary는 body2 semibold, M Secondary는 body2 regular */
export const mPrimaryWeight = style({
  '@layer': { [componentLayer]: { fontWeight: vars.typography.body.body2.semibold.weight } },
});

export const color = styleVariants({
  // Figma: 투명 · color/text/link. Hover는 밑줄을 표시한다.
  primary: {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.link,
        ...onHoverOrPress({ vars: { [underlineLine]: 'underline' } }),
      },
    },
  },
  // Figma: 투명 · color/text/secondary. Hover는 color/text/default.
  secondary: {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.secondary,
        ...onHoverOrPress({ color: vars.color.text.default }),
      },
    },
  },
});

/** Underline을 켜면 기본 상태부터 밑줄을 표시한다. */
export const underline = style({
  '@layer': { [componentLayer]: { vars: { [underlineLine]: 'underline' } } },
});

/**
 * 경험 정리 에이전트 채팅 "이전으로 되돌리기" (Figma 이전으로 되돌리기 버튼 14878:4444).
 * caption1 · 패딩 상하 3xs(2)·좌우 2xs(4) · radius-sm · 아이콘 18 에셋.
 * 라벨 text/secondary → Hover text/default, 아이콘 icon/default → Hover icon/default-hover,
 * Hover 배경 color/bg/hover(#F6F8FA).
 */
export const revert = style({
  '@layer': {
    [componentLayer]: {
      ...typography(vars.typography.caption.caption1.regular),
      padding: `${vars.spacing['3xs']} ${vars.spacing['2xs']}`,
      borderRadius: vars.radius.sm,
      color: vars.color.text.secondary,
      vars: { [iconColor]: vars.color.icon.default },
      ...onHoverOrPress(
        {
          backgroundColor: vars.color.bg.hover,
          color: vars.color.text.default,
          vars: { [iconColor]: vars.color.icon.defaultHover },
        },
        { '&:focus-visible': { borderRadius: vars.radius.sm } },
      ),
    },
  },
});
