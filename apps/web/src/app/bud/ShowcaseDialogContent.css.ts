import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '@/styles/layers.css';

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
