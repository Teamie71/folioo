import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

const overlayFadeIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

const overlayFadeOut = keyframes({
  from: { opacity: 1 },
  to: { opacity: 0 },
});

const panelSlideIn = keyframes({
  from: { transform: 'translateX(100%)' },
  to: { transform: 'translateX(0)' },
});

const panelSlideOut = keyframes({
  from: { transform: 'translateX(0)' },
  to: { transform: 'translateX(100%)' },
});

export const overlayMotion = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        '&[data-state="open"]': {
          animation: `${overlayFadeIn} 200ms ease-out`,
        },
        '&[data-state="closed"]': {
          animation: `${overlayFadeOut} 180ms ease-in`,
        },
      },
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          selectors: {
            '&[data-state="open"]': { animation: 'none' },
            '&[data-state="closed"]': { animation: 'none' },
          },
        },
      },
    },
  },
});

export const panelMotion = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        '&[data-state="open"]': {
          animation: `${panelSlideIn} 220ms cubic-bezier(0.22, 1, 0.36, 1)`,
        },
        '&[data-state="closed"]': {
          animation: `${panelSlideOut} 180ms ease-in`,
        },
      },
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          selectors: {
            '&[data-state="open"]': { animation: 'none' },
            '&[data-state="closed"]': { animation: 'none' },
          },
        },
      },
    },
  },
});
