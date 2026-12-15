import { vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { header, body, textfield } = vars.typography;

const frame = {
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
} as const;

const lineBase = style({
  '@layer': {
    [componentLayer]: { ...frame, display: 'flex', alignItems: 'center' },
  },
});

/** 실제 글자가 들어올 줄 자리. 콘텐츠로 바뀔 때 높이가 튀지 않게 타이포 줄 높이를 쓴다. */
export const line = styleVariants(
  {
    h5: header.h5.lineHeight,
    body2: body.body2.semibold.lineHeight,
    textfield: textfield.lineHeight,
  },
  (height) => [lineBase, { '@layer': { [componentLayer]: { height } } }],
);

const barBase = style({
  '@layer': {
    [componentLayer]: { width: '100%', borderRadius: vars.radius.xs },
  },
});

/** 줄 안에 그리는 띠. Figma: 줄 높이 − spacing-2xs, textfield는 spacing-lg */
export const bar = styleVariants(
  {
    h5: `calc(${header.h5.lineHeight} - ${vars.spacing['2xs']})`,
    body2: `calc(${body.body2.semibold.lineHeight} - ${vars.spacing['2xs']})`,
    textfield: vars.spacing.lg,
  },
  (height) => [barBase, { '@layer': { [componentLayer]: { height } } }],
);

export const block = style({
  '@layer': { [componentLayer]: { ...frame, display: 'block' } },
});

export const blockRadius = styleVariants(
  { md: vars.radius.md, lg: vars.radius.lg },
  (borderRadius) => ({
    '@layer': { [componentLayer]: { borderRadius } },
  }),
);

export const tone = styleVariants(
  { subtle: vars.color.bg.hover, strong: vars.color.bg.skeleton },
  (backgroundColor) => ({ '@layer': { [componentLayer]: { backgroundColor } } }),
);
