import { vars } from '@bud-design/tokens';
import { createVar, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';
import { hoverTiming } from '../../../interactions/Hover/Hover.css';
import { pressTransition, pressable } from '../../../interactions/Press/Press.css';

/** 로고 색. 서비스마다 정해지고 Disabled에서 라벨과 같은 색이 된다. */
const logoColor = createVar();

const inactive = '&[aria-disabled="true"]';

const typography = vars.typography.body.body2.semibold;

/**
 * Figma Social Login Button (14868:763).
 * 패딩 상하 spacing-xs · 좌우 spacing-md, radius-md, 로고와 라벨 사이 spacing-xs, 라벨 body2/semibold.
 * 높이는 8 + 줄높이 24 + 8 = 40으로 시안과 같다.
 * 너비는 부모를 채운다. 로그인 화면이 버튼 그룹 너비(시안 304)를 정한다.
 * Hover에서도 브랜드 배경을 유지하고, 눌림은 공통 0.95 모션만 쓴다.
 */
export const root = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        margin: 0,
        border: 0,
        padding: `${vars.spacing.xs} ${vars.spacing.md}`,
        gap: vars.spacing.xs,
        borderRadius: vars.radius.md,
        fontFamily: `${vars.typography.font.default}, sans-serif`,
        fontSize: typography.size,
        fontWeight: typography.weight,
        lineHeight: typography.lineHeight,
        letterSpacing: typography.letterSpacing,
        textAlign: 'center',
        textDecoration: 'none',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: `background-color ${hoverTiming}, color ${hoverTiming}, ${pressTransition}`,
        selectors: {
          // ActionButton과 같은 버튼 바깥 2px 간격 + 1.5px 링
          '&:focus-visible': {
            outline: `1.5px solid ${vars.color.border.primary}`,
            outlineOffset: 2,
          },
          // ActionButton Primary 비활성 외형. 로고도 라벨과 같은 색이 된다.
          [inactive]: {
            cursor: 'not-allowed',
            background: vars.color.bg.unactive,
            color: vars.color.text.inverse,
            vars: { [logoColor]: vars.color.icon.inverse },
          },
        },
      },
    },
  },
]);

export const logo = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      flexShrink: 0,
      color: logoColor,
    },
  },
});

export const socialType = styleVariants({
  // Figma: color/social/kakao 배경 · 라벨 검정 85%(카카오 로그인 버튼 가이드) · 로고 kakao/logo(#000)
  kakao: {
    '@layer': {
      [componentLayer]: {
        vars: { [logoColor]: vars.color.icon.strong },
        background: vars.color.social.kakao,
        // 대응 토큰이 없어 시안 값을 그대로 쓴다.
        color: 'rgba(0, 0, 0, 0.85)',
      },
    },
  },
  // Figma: color/social/naver 배경 · 라벨 color/text/inverse · 로고 흰색
  naver: {
    '@layer': {
      [componentLayer]: {
        vars: { [logoColor]: vars.color.icon.inverse },
        background: vars.color.social.naver,
        color: vars.color.text.inverse,
      },
    },
  },
});
