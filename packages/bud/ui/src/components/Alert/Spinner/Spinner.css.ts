import { vars } from '@bud-design/tokens';
import { createVar, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

/**
 * Rive 뷰 모델 색 속성에 해당하는 값. 생성된 SVG가 토큰 CSS 변수를 그대로 쓰므로
 * 테마가 바뀌면 토큰 쪽 값만 따라간다.
 */
export const trackColor = createVar();
export const arcStartColor = createVar();
export const arcEndColor = createVar();
/** Inline·Button 스피너(단색 아트보드)는 트랙·그라데이션 없이 이 색 하나만 쓴다. */
export const solidColor = createVar();

export const root = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: vars.spacing.xs,
      verticalAlign: 'middle',
    },
  },
});

export const tone = styleVariants({
  brand: {
    '@layer': {
      [componentLayer]: {
        vars: {
          [trackColor]: vars.color.icon.default,
          [arcStartColor]: vars.color.gradient.top,
          [arcEndColor]: vars.color.gradient.bottom,
          [solidColor]: vars.color.icon.primary,
        },
        color: vars.color.text.default,
      },
    },
  },
  inverse: {
    '@layer': {
      [componentLayer]: {
        vars: {
          [trackColor]: vars.color.icon.default,
          [arcStartColor]: vars.color.icon.inverse,
          [arcEndColor]: vars.color.icon.inverse,
          [solidColor]: vars.color.icon.inverse,
        },
        color: vars.color.text.inverse,
      },
    },
  },
});

/** 스피너 그림(SVG) 자리. */
export const canvasBox = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      flexShrink: 0,
    },
  },
});

const square = (size: string) => ({
  '@layer': { [componentLayer]: { width: size, height: size } },
});

/** Inline 12 · Button 20 · Page 60 */
export const size = styleVariants({
  inline: square(vars.spacing.sm),
  button: square(vars.spacing.lg),
  page: square(vars.spacing['4xl']),
});

export const label = style({
  '@layer': {
    [componentLayer]: {
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      fontSize: vars.typography.caption.caption1.regular.size,
      fontWeight: vars.typography.caption.caption1.regular.weight,
      lineHeight: vars.typography.caption.caption1.regular.lineHeight,
      letterSpacing: vars.typography.caption.caption1.regular.letterSpacing,
      textAlign: 'center',
    },
  },
});
