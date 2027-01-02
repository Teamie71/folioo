import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';
import { hoverTiming } from '../../../../interactions/Hover/Hover.css';
import { componentLayer } from '../../../../layers.css';
import { rowIcon } from '../../NavigationItem/NavigationItem.css';

const { radius, spacing } = vars;

export const expandedWidthValue = 'var(--bud-sidebar-expanded-width, 15rem)';

/** 폭과 내용이 함께 쓰는 시간과 곡선. 서로 다르면 아이콘이 Sidebar보다 먼저 가거나 늦게 따라온다. */
const foldTiming = '300ms cubic-bezier(0.4, 0, 0.2, 1)';

export const sidebarWidthTransition = style({
  '@layer': {
    [componentLayer]: {
      transition: `inline-size ${foldTiming}, box-shadow 200ms ease-out, border-color 200ms ease-out`,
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
      transition: `opacity ${hoverTiming}`,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

const noMotion = { '(prefers-reduced-motion: reduce)': { transition: 'none' } };

/*
 * 펼침과 접힘은 같은 아이콘이 이어서 움직이는 하나의 모션이다.
 * 움직이는 동안에는 펼친 메뉴가 접힌 모습(folded)과 펼친 모습 사이를 오가고,
 * 로고 심볼은 접힌 쪽이 맡는다. 두 모습이 정확히 겹쳐야 바뀌는 순간이 보이지 않는다.
 */

export const collapsedWidthValue = spacing['4xl'];

/** 접힌 메뉴와 펼친 메뉴의 왼쪽 위치 차이. */
const menuShift = `((${collapsedWidthValue} - ${spacing['3xl']}) / 2 - ${spacing.md})`;

/** 글자가 드러날 때 끝에 두는 그라데이션 폭. */
const revealFade = '80px';

/** 움직이는 동안의 펼친 내용. */
export const expandedMoving = style({});

/** 접힌 모습과 겹치는 펼친 내용. 펼칠 때는 여기서 출발하고 접을 때는 여기서 끝난다. */
export const expandedFolded = style({});

/** 글자처럼 펼친 상태에만 있는 부분. 왼쪽부터 그라데이션으로 드러나고 반대로 가려진다. */
const revealMask = {
  maskImage: `linear-gradient(to right, #000 calc(50% - ${revealFade} / 2), transparent calc(50% + ${revealFade} / 2))`,
  maskRepeat: 'no-repeat',
  maskSize: `calc(200% + ${revealFade}) 100%`,
  maskPosition: '0% 0',
  transition: `mask-position ${foldTiming}`,
} as const;
const revealMaskFolded = { maskPosition: '100% 0' };

export const revealPart = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        [`${expandedMoving} &`]: revealMask,
        [`${expandedFolded} &`]: revealMaskFolded,
      },
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          selectors: { [`${expandedMoving} &`]: { transition: 'none' } },
        },
      },
    },
  },
});

/** 움직이는 동안 심볼은 접힌 쪽이 그리므로 로고에서는 글자만 남긴다. */
export const wordmarkOnly = style({
  '@layer': {
    [componentLayer]: {
      selectors: { [`${expandedMoving} &`]: { clipPath: 'inset(0 0 0 25%)' } },
    },
  },
});

export const foldingMenu = style({
  '@layer': {
    [componentLayer]: {
      transition: `translate ${foldTiming}`,
      '@media': noMotion,
      selectors: { [`${expandedFolded} &`]: { translate: `calc${menuShift}` } },
    },
  },
});

/** 메뉴 행을 가리키는 표시. 행의 세로 위치는 접힘과 펼침에서 같다. */
export const foldingMenuGroup = style({});

export const foldingDivider = style({
  '@layer': {
    [componentLayer]: {
      transition: `translate ${foldTiming}, clip-path ${foldTiming}`,
      '@media': noMotion,
      selectors: {
        [`${expandedMoving} &`]: { clipPath: 'inset(0 0 0 0)' },
        [`${expandedFolded} &`]: {
          translate: `calc(${spacing.xs} - ${spacing.md} - ${spacing['2xs']} - ${menuShift})`,
          clipPath: `inset(0 calc(${expandedWidthValue} - (${spacing.md} + ${spacing['2xs']}) * 2 - (${collapsedWidthValue} - ${spacing.xs} * 2)) 0 0)`,
        },
      },
    },
  },
});

// 메뉴 배경: 접힌 정사각형에서 Sidebar와 함께 넓어진다.
globalStyle(`${expandedMoving} ${foldingMenuGroup} > *`, {
  '@layer': {
    [componentLayer]: {
      clipPath: `inset(0 0 0 0 round ${radius.xs})`,
      transition: `clip-path ${foldTiming}, background-color ${hoverTiming}`,
      '@media': noMotion,
    },
  },
});
globalStyle(`${expandedFolded} ${foldingMenuGroup} > *`, {
  '@layer': {
    [componentLayer]: {
      clipPath: `inset(0 calc(${expandedWidthValue} - ${spacing.md} * 2 - ${spacing['3xl']}) 0 0 round ${radius.md})`,
    },
  },
});

// 메뉴 아이콘: 접힌 24px과 펼친 20px 사이를 이어서 움직인다.
globalStyle(`${expandedMoving} ${foldingMenuGroup} ${rowIcon}:first-child`, {
  '@layer': {
    [componentLayer]: {
      transition: `scale ${foldTiming}, translate ${foldTiming}`,
      '@media': noMotion,
    },
  },
});
globalStyle(`${expandedFolded} ${foldingMenuGroup} ${rowIcon}:first-child`, {
  '@layer': {
    [componentLayer]: {
      scale: '1.2',
      translate: `calc(${spacing['3xl']} / 2 - ${spacing.xs} - ${spacing.lg} / 2)`,
    },
  },
});

// 메뉴 글자와 화살표
globalStyle(`${expandedMoving} ${foldingMenuGroup} ${rowIcon}:first-child ~ *`, {
  '@layer': { [componentLayer]: { ...revealMask, '@media': noMotion } },
});
globalStyle(`${expandedFolded} ${foldingMenuGroup} ${rowIcon}:first-child ~ *`, {
  '@layer': { [componentLayer]: revealMaskFolded },
});

/** 움직이는 동안의 접힌 내용. 다 접혔을 때의 자리에 고정해 펼친 내용 위에 둔다. */
export const collapsedMoving = style({
  '@layer': {
    [componentLayer]: { position: 'absolute', insetBlock: 0, insetInlineStart: 0 },
  },
});

/** 로고 심볼이 펼친 로고의 심볼과 겹치는 모습. */
export const symbolUnfolded = style({});

/** 움직이는 동안 메뉴 아이콘은 펼친 쪽이 그린다. 접히는 도중에도 누를 수 있게 자리는 남긴다. */
export const collapsedMenuMotion = style({
  '@layer': {
    [componentLayer]: { selectors: { [`${collapsedMoving} &`]: { opacity: 0 } } },
  },
});

/** 접힌 심볼과 펼친 로고의 심볼(0.86배) 사이를 이어서 움직인다. */
export const foldingSymbol = style({
  '@layer': {
    [componentLayer]: {
      transformOrigin: 'center',
      transition: `scale ${foldTiming}, translate ${foldTiming}`,
      '@media': noMotion,
      selectors: { [`${symbolUnfolded} &`]: { scale: '0.8585', translate: '-0.93px 0.05px' } },
    },
  },
});
