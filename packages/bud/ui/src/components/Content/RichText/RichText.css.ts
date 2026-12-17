import { text, vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';
import {
  highlightFadeOut,
  highlightWipeIn,
  markColorVar,
} from './Interaction/RichTextHighlightMotion.css';

export const root = style([
  text.textfield,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.default,
        overflowWrap: 'anywhere',
        wordBreak: 'keep-all',
      },
    },
  },
]);

globalStyle(`${root} > :first-child`, {
  '@layer': { [componentLayer]: { marginTop: vars.spacing.none } },
});

globalStyle(`${root} > :last-child`, {
  '@layer': { [componentLayer]: { marginBottom: vars.spacing.none } },
});

// 본문 문단
globalStyle(`${root} p`, {
  '@layer': {
    [componentLayer]: {
      marginBlock: vars.spacing.md,
    },
  },
});

// 내부 제목 (시각 스타일은 h1 · h3 · h4 · body2.bold 4단계 고정, 하단 밑줄 없음)
export const heading1 = style([
  text.header.h1,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.default,
        marginTop: vars.spacing.xl,
        marginBottom: vars.spacing.xs,
      },
    },
  },
]);

export const heading2 = style([
  text.header.h3,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.default,
        marginTop: vars.spacing.xl,
        marginBottom: vars.spacing.xs,
      },
    },
  },
]);

export const heading3 = style([
  text.header.h4,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.default,
        marginTop: vars.spacing.xl,
        marginBottom: vars.spacing.xs,
      },
    },
  },
]);

export const headingSub = style([
  text.body.body2.bold,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.default,
        marginTop: vars.spacing.xl,
        marginBottom: vars.spacing.xs,
      },
    },
  },
]);

// 목록 (들여쓰기 spacing.xl · 항목 간 spacing.2xs · 중첩 및 읽기 전용 체크 목록)
globalStyle(`${root} ul`, {
  '@layer': {
    [componentLayer]: {
      listStyleType: 'disc',
      paddingInlineStart: vars.spacing.xl,
      marginBlock: vars.spacing.md,
    },
  },
});

globalStyle(`${root} ol`, {
  '@layer': {
    [componentLayer]: {
      listStyleType: 'decimal',
      paddingInlineStart: vars.spacing.xl,
      marginBlock: vars.spacing.md,
    },
  },
});

globalStyle(`${root} li`, {
  '@layer': {
    [componentLayer]: {
      marginBlock: vars.spacing['2xs'],
    },
  },
});

globalStyle(`${root} li > ul, ${root} li > ol`, {
  '@layer': {
    [componentLayer]: {
      marginBlock: vars.spacing['2xs'],
    },
  },
});

globalStyle(`${root} li > p`, {
  '@layer': {
    [componentLayer]: {
      marginBlock: vars.spacing['2xs'],
    },
  },
});

globalStyle(`${root} ul.contains-task-list:not(:has(> li:not(.task-list-item)))`, {
  '@layer': {
    [componentLayer]: {
      listStyleType: 'none',
      paddingInlineStart: vars.spacing.none,
    },
  },
});

globalStyle(`${root} li > ul.contains-task-list:not(:has(> li:not(.task-list-item)))`, {
  '@layer': {
    [componentLayer]: {
      paddingInlineStart: vars.spacing.xl,
    },
  },
});

globalStyle(`${root} li.task-list-item`, {
  '@layer': {
    [componentLayer]: {
      listStyleType: 'none',
    },
  },
});

globalStyle(`${root} input[type="checkbox"]`, {
  '@layer': {
    [componentLayer]: {
      margin: vars.spacing.none,
      marginInlineEnd: vars.spacing.xs,
      verticalAlign: 'middle',
      accentColor: vars.color.bg.primary,
      cursor: 'default',
    },
  },
});

// 인용문 (textfield · 앞쪽 여백 spacing.sm · 문단과 spacing.md · 테두리 border.divider)
globalStyle(`${root} blockquote`, {
  '@layer': {
    [componentLayer]: {
      marginInline: vars.spacing.none,
      marginBlock: vars.spacing.md,
      paddingInlineStart: vars.spacing.sm,
      borderInlineStart: `3px solid ${vars.color.border.divider}`,
      color: vars.color.text.default,
    },
  },
});

globalStyle(`${root} blockquote > :first-child`, {
  '@layer': { [componentLayer]: { marginTop: vars.spacing.none } },
});

globalStyle(`${root} blockquote > :last-child`, {
  '@layer': { [componentLayer]: { marginBottom: vars.spacing.none } },
});

// 구분선 (위아래 spacing.md · border.divider)
globalStyle(`${root} hr`, {
  '@layer': {
    [componentLayer]: {
      border: 0,
      borderTop: `1px solid ${vars.color.border.divider}`,
      marginBlock: vars.spacing.md,
    },
  },
});

// 링크 (color.text.link · 밑줄 유지 · 키보드 포커스 color.border.focus)
globalStyle(`${root} a`, {
  '@layer': {
    [componentLayer]: {
      color: vars.color.text.link,
      textDecoration: 'underline',
      textUnderlineOffset: '2px',
      borderRadius: vars.radius['2xs'],
    },
  },
});

globalStyle(`${root} a:focus-visible`, {
  '@layer': {
    [componentLayer]: {
      outline: `2px solid ${vars.color.border.focus}`,
      outlineOffset: vars.spacing['3xs'],
    },
  },
});

// 인라인 서식
globalStyle(`${root} strong`, {
  '@layer': {
    [componentLayer]: {
      fontWeight: vars.typography.body.body2.bold.weight,
    },
  },
});

globalStyle(`${root} del`, {
  '@layer': {
    [componentLayer]: {
      textDecoration: 'line-through',
    },
  },
});

// 인라인 코드 · 코드 블록 (본문과 같은 textfield 타이포, 표면 color.bg.subtle)
globalStyle(`${root} code`, {
  '@layer': {
    [componentLayer]: {
      fontFamily: 'inherit',
      fontSize: 'inherit',
      lineHeight: 'inherit',
      backgroundColor: vars.color.bg.subtle,
      color: vars.color.text.default,
      paddingInline: vars.spacing['2xs'],
      borderRadius: vars.radius.xs,
    },
  },
});

globalStyle(`${root} pre`, {
  '@layer': {
    [componentLayer]: {
      fontFamily: 'inherit',
      fontSize: 'inherit',
      lineHeight: 'inherit',
      marginBlock: vars.spacing.md,
      padding: vars.spacing.md,
      borderRadius: vars.radius.md,
      backgroundColor: vars.color.bg.subtle,
      color: vars.color.text.default,
      overflowX: 'auto',
      maxWidth: '100%',
      boxSizing: 'border-box',
    },
  },
});

globalStyle(`${root} pre:focus-visible`, {
  '@layer': {
    [componentLayer]: {
      outline: `2px solid ${vars.color.border.focus}`,
      outlineOffset: vars.spacing['3xs'],
    },
  },
});

globalStyle(`${root} pre > code`, {
  '@layer': {
    [componentLayer]: {
      display: 'block',
      paddingInline: vars.spacing.none,
      borderRadius: vars.radius.none,
      backgroundColor: 'transparent',
      whiteSpace: 'pre',
    },
  },
});

// Markdown 표 (좁은 화면 가로 스크롤 래퍼 + 헤더 body2.bold/bg.subtle + 셀 body2.regular)
export const tableWrapper = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      maxWidth: '100%',
      overflowX: 'auto',
      marginBlock: vars.spacing.md,
      selectors: {
        '&:focus-visible': {
          outline: `2px solid ${vars.color.border.focus}`,
          outlineOffset: vars.spacing['3xs'],
        },
      },
    },
  },
});

globalStyle(`${tableWrapper} table`, {
  '@layer': {
    [componentLayer]: {
      width: '100%',
      borderCollapse: 'collapse',
    },
  },
});

export const tableHeaderCell = style([
  text.body.body2.bold,
  {
    '@layer': {
      [componentLayer]: {
        backgroundColor: vars.color.bg.subtle,
        color: vars.color.text.default,
        border: `1px solid ${vars.color.border.divider}`,
        paddingInline: vars.spacing.sm,
        paddingBlock: vars.spacing.xs,
        textAlign: 'left',
        whiteSpace: 'nowrap',
      },
    },
  },
]);

export const tableCell = style([
  text.body.body2.regular,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.default,
        border: `1px solid ${vars.color.border.divider}`,
        paddingInline: vars.spacing.sm,
        paddingBlock: vars.spacing.xs,
      },
    },
  },
]);

// 첨삭 원문 강조 (<mark data-annotation="reduce|emphasize">)
globalStyle(`${root} mark[data-annotation]`, {
  '@layer': {
    [componentLayer]: {
      backgroundColor: 'transparent',
      backgroundImage: `linear-gradient(90deg, ${markColorVar}, ${markColorVar})`,
      backgroundRepeat: 'no-repeat',
      backgroundPosition: '0 0',
      backgroundSize: '100% 100%',
      color: vars.color.text.default,
      borderRadius: vars.radius['2xs'],
    },
  },
});

globalStyle(`${root} mark[data-annotation="reduce"]`, {
  '@layer': {
    [componentLayer]: {
      vars: {
        [markColorVar]: vars.color.bg.errorLight,
      },
    },
  },
});

globalStyle(`${root} mark[data-annotation="emphasize"]`, {
  '@layer': {
    [componentLayer]: {
      vars: {
        [markColorVar]: vars.color.bg.successLight,
      },
    },
  },
});

globalStyle(`${root}[data-annotation-phase="entering"] mark[data-annotation]`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${highlightWipeIn} 320ms cubic-bezier(0.22, 1, 0.36, 1) both`,
        },
      },
    },
  },
});

globalStyle(`${root}[data-annotation-phase="exiting"] mark[data-annotation]`, {
  '@layer': {
    [componentLayer]: {
      backgroundImage: 'none',
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: `${highlightFadeOut} 150ms ease-out forwards`,
        },
        '(prefers-reduced-motion: reduce)': {
          backgroundColor: 'transparent',
        },
      },
    },
  },
});

globalStyle(`${root} a mark[data-annotation]`, {
  '@layer': {
    [componentLayer]: {
      color: 'inherit',
    },
  },
});

// 축소·강조 종류 스크린리더 문구 보조
globalStyle(`${root} span[data-annotation-label="true"]`, {
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: '1px',
      height: '1px',
      padding: 0,
      margin: '-1px',
      overflow: 'hidden',
      clip: 'rect(0, 0, 0, 0)',
      whiteSpace: 'nowrap',
      border: 0,
    },
  },
});
