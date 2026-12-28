import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { spacing: s, color: c } = vars;
const { regular } = vars.typography.caption.caption1;

export const root = style({
  '@layer': {
    [componentLayer]: {
      // 숨긴 라벨(visuallyHidden)의 기준 상자
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      flexShrink: 0,
      verticalAlign: 'middle',
    },
  },
});

export const rootActive = style({
  '@layer': {
    [componentLayer]: {
      alignItems: 'flex-start',
      flexShrink: 1,
      minWidth: 0,
      maxWidth: '100%',
    },
  },
});

export const rootStack = style({
  '@layer': {
    [componentLayer]: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: s.xs,
      flexShrink: 1,
      minWidth: 0,
      maxWidth: '100%',
    },
  },
});

export const row = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      minWidth: 0,
      maxWidth: '100%',
    },
  },
});

export const rowActive = style({
  '@layer': {
    [componentLayer]: {
      alignItems: 'flex-start',
    },
  },
});

/** 14px 상자 가운데의 6px 점. 스피너(12)와 점이 같은 줄에서 비슷한 자리를 차지하게 한다. */
export const dotBox = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      width: `calc(${s.sm} + ${s['3xs']})`,
      height: `calc(${s.sm} + ${s['3xs']})`,
    },
  },
});

/** Active 20px 상자. body2(24px 행 높이) 첫 줄 중앙에 맞추기 위해 위쪽 2px 보정한다. */
export const dotBoxActive = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      width: s.lg,
      height: s.lg,
      marginBlockStart: s['3xs'],
    },
  },
});

const dotSize = `calc(${s['2xs']} + ${s['3xs']})`;
const dotBase = style({
  '@layer': {
    [componentLayer]: {
      width: dotSize,
      height: dotSize,
      borderRadius: vars.radius.full,
      opacity: 0.6,
    },
  },
});

export const dot = {
  ...styleVariants(
    { success: c.bg.success, error: c.bg.error },
    (backgroundColor) => [dotBase, { '@layer': { [componentLayer]: { backgroundColor } } }],
  ),
  active: style({
    '@layer': {
      [componentLayer]: {
        width: s.sm,
        height: s.sm,
        borderRadius: vars.radius.full,
        backgroundImage: `linear-gradient(180deg, ${c.gradient.top}, ${c.gradient.bottom})`,
      },
    },
  }),
};

const labelBase = style({
  '@layer': {
    [componentLayer]: {
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      fontSize: regular.size,
      fontWeight: regular.weight,
      lineHeight: regular.lineHeight,
      letterSpacing: regular.letterSpacing,
      whiteSpace: 'nowrap',
    },
  },
});

/**
 * 보이는 점·스피너와 라벨 사이는 spacing-xs(8)다.
 * 점은 상자 안에 4px 여백이 있어 바깥 간격은 spacing-2xs(4)만 더한다.
 * Active는 20px 상자 우측에 spacing-2xs(4) 간격으로 body2/regular 문구를 배치하며 줄바꿈을 허용한다.
 */
export const label = {
  ...styleVariants(
    {
      working: { color: c.text.default, marginInlineStart: s.xs },
      success: { color: c.text.default, marginInlineStart: s['2xs'] },
      error: { color: c.text.error, marginInlineStart: s['2xs'] },
    },
    (rule) => [labelBase, { '@layer': { [componentLayer]: rule } }],
  ),
  active: style([
    text.body.body2.regular,
    {
      '@layer': {
        [componentLayer]: {
          color: c.text.secondary,
          marginInlineStart: s['2xs'],
          minWidth: 0,
          whiteSpace: 'normal',
          wordBreak: 'keep-all',
          overflowWrap: 'anywhere',
        },
      },
    },
  ]),
};

export const description = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        display: 'block',
        color: c.text.secondary,
        paddingInlineStart: `calc(${s.sm} + ${s['3xs']} + ${s['2xs']})`,
        wordBreak: 'keep-all',
        overflowWrap: 'anywhere',
      },
    },
  },
]);

export const descriptionActive = style({
  '@layer': {
    [componentLayer]: {
      paddingInlineStart: s.xl,
    },
  },
});

export const visuallyHidden = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      clipPath: 'inset(50%)',
      overflow: 'hidden',
      whiteSpace: 'nowrap',
    },
  },
});
