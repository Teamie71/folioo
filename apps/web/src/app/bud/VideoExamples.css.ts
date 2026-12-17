import { vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';

// 스크롤바 숨김 및 스냅 동작 (Tailwind로 표현하기 어려운 벤더 의사요소 포함)
export const hiwTrack = style({
  scrollSnapType: 'x mandatory',
  scrollbarWidth: 'none',
  selectors: {
    '&::-webkit-scrollbar': {
      display: 'none',
    },
  },
});

export const hiwSlide = style({
  scrollSnapAlign: 'start',
});

// Figma 14973:1062 페이지 이동 화살표 (PC 44×44, Mobile 28×28)
export const hiwArrowButton = style({
  borderRadius: vars.radius.full,
  selectors: {
    '&:focus-visible': {
      outline: `2px solid ${vars.color.border.focus}`,
      outlineOffset: vars.spacing['3xs'],
    },
  },
});

export const hiwArrowCircle = styleVariants({
  desktop: {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: '2.75rem', // 44px
    height: '2.75rem',
    borderRadius: vars.radius.full,
    border: '1px solid #F2F2F2',
    background:
      'linear-gradient(135deg, rgba(255, 255, 255, 0.85), rgba(242, 242, 242, 0.6))',
    boxShadow: `0 2px 4px ${vars.shadowColor.overlay}`,
    color: vars.color.icon.primary,
  },
  mobile: {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: '1.75rem', // 28px
    height: '1.75rem',
    borderRadius: vars.radius.full,
    border: '1px solid #F2F2F2',
    background:
      'linear-gradient(135deg, rgba(255, 255, 255, 0.85), rgba(242, 242, 242, 0.6))',
    boxShadow: `0 2px 4px ${vars.shadowColor.overlay}`,
    color: vars.color.icon.primary,
  },
});

export const hiwArrowPrev = style({});

globalStyle(`${hiwArrowPrev} svg`, {
  transform: 'scaleX(-1)',
});

globalStyle(`${hiwArrowCircle.desktop} svg`, {
  width: '0.625rem',
  height: '1.375rem',
});

globalStyle(`${hiwArrowCircle.mobile} svg`, {
  width: '0.4375rem',
  height: '0.875rem',
});
