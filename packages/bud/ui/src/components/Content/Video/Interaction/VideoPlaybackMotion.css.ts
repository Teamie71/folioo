import { vars } from '@bud-design/tokens';
import { keyframes, style } from '@vanilla-extract/css';

import { componentLayer } from '../../../../layers.css';

const controlRippleSpread = keyframes({
  '0%': {
    transform: 'scale(1)',
    opacity: 0.72,
  },
  '100%': {
    transform: 'scale(1.85)',
    opacity: 0,
  },
});

export const controlRipple = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      inset: 0,
      borderRadius: vars.radius.full,
      border: `1.5px solid ${vars.color.icon.default}`,
      backgroundColor: vars.color.bg.hover,
      pointerEvents: 'none',
      transformOrigin: 'center',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${controlRippleSpread} 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards`,
        },
        '(prefers-reduced-motion: reduce)': {
          display: 'none',
        },
      },
    },
  },
});
