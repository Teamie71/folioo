import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { color, radius, spacing } = vars;

export const root = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-block',
        boxSizing: 'border-box',
        maxWidth: '100%',
        padding: `${spacing['2xs']} ${spacing.sm}`,
        borderRadius: radius.full,
        backgroundColor: color.bg.default,
        color: color.text.default,
        boxShadow: `inset 0 0 0 1px ${color.border.button}`,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        verticalAlign: 'middle',
        '@media': {
          '(forced-colors: active)': { border: '1px solid CanvasText' },
        },
      },
    },
  },
]);
