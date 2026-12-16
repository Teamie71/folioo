import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

/**
 * 띠 위로 밝은 광택이 왼쪽에서 오른쪽으로 지나간다.
 * Figma에는 값이 없어 레거시(experience-skeleton.module.css)의 광택 색 · 시간 · 곡선을 그대로 쓴다.
 * 모션 줄이기 설정을 켠 사용자에게는 광택 없이 정적인 띠만 보인다.
 */
const sheen =
  'linear-gradient(90deg, transparent 0%, rgb(255 255 255 / 42%) 50%, transparent 100%)';

const sweep = keyframes({
  from: { transform: 'translateX(-100%)' },
  to: { transform: 'translateX(100%)' },
});

export const shimmer = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      overflow: 'hidden',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          selectors: {
            '&::after': {
              content: '',
              position: 'absolute',
              inset: 0,
              background: sheen,
              transform: 'translateX(-100%)',
              animation: `${sweep} 2.4s ease-in-out infinite`,
              pointerEvents: 'none',
            },
          },
        },
      },
    },
  },
});
