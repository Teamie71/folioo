import { createVar, keyframes } from '@vanilla-extract/css';

export const markColorVar = createVar();

export const highlightWipeIn = keyframes({
  '0%': {
    backgroundSize: '0% 100%',
  },
  '100%': {
    backgroundSize: '100% 100%',
  },
});

export const highlightFadeOut = keyframes({
  '0%': {
    backgroundColor: markColorVar,
  },
  '100%': {
    backgroundColor: 'transparent',
  },
});
