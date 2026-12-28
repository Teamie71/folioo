import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

/**
 * 성공 · 실패 점이 숨 쉬듯 옅어졌다 돌아온다. 크기는 바꾸지 않고 불투명도만 움직인다.
 * 6px 점에서도 움직임이 보이도록 시안의 60%를 사이에 두고 100%와 30%를 오간다.
 * Figma에는 값이 없어 시간 · 곡선은 레거시 radar-breathe(RecommendationLoading.module.css)를 따른다.
 * 모션 줄이기 설정을 켠 사용자에게는 시안의 정적인 점(60%)만 보인다.
 */
const breathe = keyframes({
  '0%, 100%': { opacity: 1 },
  '50%': { opacity: 0.3 },
});

export const breathing = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${breathe} 2.4s ease-in-out infinite`,
        },
      },
    },
  },
});

/**
 * 진행 중(Active) 브랜드 그라데이션 점이 12px ↔ 4px 크기를 2.8초 주기로 반복한다.
 * Figma 디자인 v.3A 원 애니메이션(80:333)의 키프레임(0% · 46.66% · 93.2% · 100%)과 곡선(ease-in)을 따른다.
 * 모션 줄이기 설정에서는 12px 정적 원으로 멈춘다.
 */
const pulse = keyframes({
  '0%': {
    transform: 'scale(1)',
    animationTimingFunction: 'ease-in',
  },
  '46.66%': {
    transform: 'scale(0.3333)',
    animationTimingFunction: 'ease-in',
  },
  '93.2%': {
    transform: 'scale(1)',
    animationTimingFunction: 'linear',
  },
  '100%': {
    transform: 'scale(1)',
  },
});

export const pulsing = style({
  '@layer': {
    [componentLayer]: {
      transformOrigin: '50% 50%',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${pulse} 2.8s infinite`,
        },
      },
    },
  },
});
