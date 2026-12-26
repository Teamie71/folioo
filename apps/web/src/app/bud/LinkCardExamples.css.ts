import { style } from '@vanilla-extract/css';

export const previewLink = style({
  cursor: 'pointer',
  '@media': {
    '(prefers-reduced-motion: no-preference)': {
      transition:
        'scale var(--bud-press-out-duration, 180ms) cubic-bezier(0.22, 1, 0.36, 1)',
      ':active': {
        scale: 'var(--bud-press-scale, 0.95)',
        transitionDuration: 'var(--bud-press-in-duration, 60ms)',
      },
    },
  },
});
