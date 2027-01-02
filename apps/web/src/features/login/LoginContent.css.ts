import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';
import { componentLayer } from '@/styles/layers.css';

const { caption1 } = vars.typography.caption;

/** 모바일 12px, PC 14px. Hover하면 Bold로 바뀐다. */
export const policyLink = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        whiteSpace: 'nowrap',
        // BUD 메뉴와 같은 hover 속도
        transition: 'font-weight var(--bud-hover-duration, 150ms) ease-out',
        '@media': {
          '(min-width: 48rem)': {
            fontSize: caption1.regular.size,
            fontWeight: caption1.regular.weight,
            lineHeight: caption1.regular.lineHeight,
            letterSpacing: caption1.regular.letterSpacing,
          },
          '(hover: hover)': {
            selectors: { '&:hover': { fontWeight: caption1.bold.weight } },
          },
        },
      },
    },
  },
]);
