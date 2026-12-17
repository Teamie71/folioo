import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

export const root = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        position: 'fixed',
        inset: 'auto',
        margin: 0,
        boxSizing: 'border-box',
        width: 'max-content',
        border: 0,
        borderRadius: vars.radius.sm,
        padding: `${vars.spacing['2xs']} ${vars.spacing.xs}`,
        backgroundColor: vars.color.bg.inverse,
        color: vars.color.text.inverse,
        whiteSpace: 'normal',
        overflow: 'visible',
        overflowWrap: 'anywhere',
        wordBreak: 'keep-all',
        cursor: 'default',
        pointerEvents: 'auto',
        visibility: 'hidden',
        selectors: {
          // 트리거와 말풍선 사이를 지나는 동안에도 hover를 유지한다.
          '&::before': {
            content: '""',
            position: 'absolute',
            insetInline: 0,
            height: vars.spacing.xs,
          },
          '&[data-placement="top"]::before': { top: '100%' },
          '&[data-placement="bottom"]::before': { bottom: '100%' },
        },
      },
    },
  },
]);

export const nonInteractive = style({
  '@layer': {
    [componentLayer]: {
      pointerEvents: 'none',
    },
  },
});
