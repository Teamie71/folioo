import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';
import { snackbarEntrance } from './Interaction/SnackbarMotion.css';

// TODO(bud-shadow): Snackbar Prompt 시안의 x · y · blur · spread. 공용 그림자 토큰을 정의하면 교체한다.
const promptShadow = `0 8px 20px 0 ${vars.shadowColor.overlay}`;

const surface = style([
  snackbarEntrance,
  {
    '@layer': {
      [componentLayer]: {
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        maxWidth: '100%',
        backgroundColor: vars.color.bg.secondary,
        color: vars.color.text.default,
        boxShadow: promptShadow,
      },
    },
  },
]);

export const layout = styleVariants({
  desktop: [
    surface,
    {
      '@layer': {
        [componentLayer]: {
          width: 'max-content',
          padding: `${vars.spacing.xl} ${vars.spacing['2xl']}`,
          borderRadius: vars.radius.xl,
          columnGap: vars.spacing['4xl'],
          rowGap: vars.spacing.md,
          flexWrap: 'wrap',
        },
      },
    },
  ],
  mobile: [
    surface,
    {
      '@layer': {
        [componentLayer]: {
          width: '100%',
          padding: `${vars.spacing.sm} ${vars.spacing.md}`,
          borderRadius: vars.radius.lg,
          justifyContent: 'space-between',
          gap: vars.spacing.md,
        },
      },
    },
  ],
});

export const content = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      minWidth: 0,
      gap: vars.spacing.xs,
      wordBreak: 'keep-all',
      overflowWrap: 'anywhere',
    },
  },
});

const copy = style({
  '@layer': {
    [componentLayer]: {
      margin: vars.spacing.none,
      whiteSpace: 'pre-line',
    },
  },
});

export const message = styleVariants({
  desktop: [copy, text.header.h5],
  mobile: [copy, text.caption.caption1.semibold],
});

export const description = style([
  copy,
  text.body.body2.regular,
  { '@layer': { [componentLayer]: { color: vars.color.text.secondary } } },
]);

export const controls = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      flexShrink: 0,
      gap: vars.spacing.md,
    },
  },
});

const actionTypography = (token: (typeof vars.typography.header)['h4']) => ({
  '@layer': {
    [componentLayer]: {
      selectors: {
        // TextButton의 상호작용은 유지하고 Snackbar 액션 글자만 시안의 토큰으로 적용한다.
        '&&': {
          fontSize: token.size,
          fontWeight: token.weight,
          lineHeight: token.lineHeight,
          letterSpacing: token.letterSpacing,
        },
      },
    },
  },
});

export const action = styleVariants({
  desktop: actionTypography(vars.typography.header.h4),
  mobile: actionTypography(vars.typography.body.body2.bold),
});
