import { style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

export const sidebarWidthTransition = style({
  '@layer': {
    [componentLayer]: {
      transition:
        'inline-size 300ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 200ms ease-out, border-color 200ms ease-out',
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

export const brandIconFade = style({
  '@layer': {
    [componentLayer]: {
      transition: 'opacity 150ms ease-out',
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});
