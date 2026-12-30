import { vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { hoverTiming } from '../../../interactions/Hover/Hover.css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';

export const root = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        padding: 0,
        border: 0,
        backgroundColor: 'transparent',
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
        transition: `background-color ${hoverTiming}, color ${hoverTiming}, ${pressTransition}`,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${vars.color.border.primary}`,
            outlineOffset: 2,
          },
          '&:disabled': { cursor: 'not-allowed' },
        },
      },
    },
  },
]);

export const icon = style({
  '@layer': {
    [componentLayer]: { display: 'inline-flex', flexShrink: 0, pointerEvents: 'none' },
  },
});

const square = (dimension: string, borderRadius: string) => ({
  width: dimension,
  height: dimension,
  borderRadius,
});

export const size = styleVariants({
  s: { '@layer': { [componentLayer]: square(vars.spacing.xl, vars.radius.xs) } },
  // Figma M 시안(사이드바·경험 목록·Undo·Redo)은 모두 radius-sm이다.
  m: { '@layer': { [componentLayer]: square(vars.spacing['2xl'], vars.radius.sm) } },
  hug: {},
});

const hover = (backgroundColor: string, color?: string) => ({
  '@media': {
    '(hover: hover)': {
      selectors: { '&:enabled:hover': color ? { backgroundColor, color } : { backgroundColor } },
    },
  },
});

// 원형 외형이 포함된 Hug 아이콘은 버튼 배경을 투명하게 유지한다.
export const assetSurface = style({
  '@layer': {
    [componentLayer]: {
      color: vars.color.icon.strong,
      selectors: { '&:disabled': { color: vars.color.icon.default } },
    },
  },
});

const outline = style({
  '@layer': {
    [componentLayer]: {
      backgroundColor: vars.color.bg.default,
      color: vars.color.icon.strong,
      border: `1px solid ${vars.color.border.button}`,
      ...hover(vars.color.bg.hover),
      selectors: {
        '&:disabled': { backgroundColor: vars.color.bg.subtle, color: vars.color.icon.default },
      },
    },
  },
});

export const surface = {
  transparent: style([
    assetSurface,
    { '@layer': { [componentLayer]: hover(vars.color.bg.hover) } },
  ]),
  // Figma 시안(PDF 파일 제거): icon/default 사각형 위에 흰 아이콘을 두고, Hover에서 icon/default-hover로 진해진다.
  filled: style({
    '@layer': {
      [componentLayer]: {
        backgroundColor: vars.color.icon.default,
        color: vars.color.icon.inverse,
        // Hover는 M · Transparent 아이콘과 같은 쌍(icon/default → icon/default-hover)으로 진해진다.
        ...hover(vars.color.icon.defaultHover),
        selectors: { '&:disabled': { backgroundColor: vars.color.bg.unactive } },
      },
    },
  }),
  outline,
};

export const transparentMuted = styleVariants(
  { default: vars.color.icon.defaultHover, strong: vars.color.icon.strong },
  (hoverColor) => ({
    '@layer': {
      [componentLayer]: {
        color: vars.color.icon.default,
        ...hover(vars.color.bg.hover, hoverColor),
      },
    },
  }),
);

export const preset = {
  compactOutline: style([
    outline,
    {
      '@layer': {
        [componentLayer]: square(
          `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
          vars.radius.sm,
        ),
      },
    },
  ]),
  send: style({
    '@layer': {
      [componentLayer]: {
        ...square(vars.spacing['2xl'], vars.radius.full),
        backgroundColor: vars.color.bg.primary,
        color: vars.color.icon.inverse,
        ...hover(vars.color.bg.primaryHover),
        selectors: { '&:disabled': { backgroundColor: vars.color.bg.unactive } },
      },
    },
  }),
};
