import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '@/styles/layers.css';

export const profileName = style([
  text.body.body2.semibold,
  {
    '@layer': {
      [componentLayer]: {
        '@media': {
          '(min-width: 48rem)': {
            fontSize: vars.typography.header.h5.size,
            fontWeight: vars.typography.header.h5.weight,
            lineHeight: vars.typography.header.h5.lineHeight,
            letterSpacing: vars.typography.header.h5.letterSpacing,
          },
        },
      },
    },
  },
]);

export const traitName = style([
  text.caption.caption1.semibold,
  {
    '@layer': {
      [componentLayer]: {
        '@media': {
          '(min-width: 48rem)': {
            fontWeight: vars.typography.caption.caption1.bold.weight,
          },
        },
      },
    },
  },
]);
