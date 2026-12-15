import { vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { header, body } = vars.typography;

/** 배경과 위아래 위치는 놓이는 화면이 정한다. 여기서는 가로 가운데 정렬과 좌우 여백만 맡는다. */
export const root = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: vars.spacing.xl,
      width: '100%',
      minWidth: 0,
      paddingInline: vars.spacing.md,
    },
  },
});

const messageBase = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      maxWidth: '100%',
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      color: vars.color.text.secondary,
      textAlign: 'center',
      // 문구의 \n을 줄바꿈으로 그리고, 좁은 화면에서는 단어 단위로 넘긴다.
      whiteSpace: 'pre-line',
      wordBreak: 'keep-all',
      overflowWrap: 'anywhere',
    },
  },
});

export const message = styleVariants(
  {
    listDesktop: header.h5,
    listMobile: body.body2.semibold,
    section: body.body2.regular,
  },
  ({ size, weight, lineHeight, letterSpacing }) => [
    messageBase,
    {
      '@layer': {
        [componentLayer]: { fontSize: size, fontWeight: weight, lineHeight, letterSpacing },
      },
    },
  ],
);
