import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

export const prompt = style({
  padding: vars.spacing.sm,
  borderRadius: vars.radius.lg,
  border: `1px solid ${vars.color.border.divider}`,
  backgroundColor: vars.color.bg.default,
  color: vars.color.text.secondary,
  ':hover': {
    color: vars.color.text.default,
    borderColor: vars.color.border.placeholder,
  },
  ':focus-visible': { outline: `2px solid ${vars.color.border.focus}` },
});

export const podium = style({
  background: `linear-gradient(to top, ${vars.color.bg.default}, #dae6ff)`,
  borderRadius: `${vars.radius.full} ${vars.radius.full} ${vars.radius.lg} ${vars.radius.lg}`,
});

export const services = style({});
globalStyle(`${services} svg > path`, { fill: 'inherit' });

export const preview = style({
  position: 'relative',
  width: '100%',
  height: '29rem',
  containerType: 'inline-size',
});

const narrow = '(max-width: 36rem)';
globalStyle(`${preview} [role="dialog"]`, {
  '@container': {
    [narrow]: {
      gridTemplateColumns: '3rem 1fr 3rem',
      gridTemplateRows: '1fr 3rem',
    },
  },
});
globalStyle(`${preview} [role="dialog"] > div`, {
  '@container': {
    [narrow]: { gridColumn: '1 / -1', minWidth: 0, padding: vars.spacing.md },
  },
});
globalStyle(`${preview} [role="dialog"] > button`, {
  '@container': { [narrow]: { gridRow: 2 } },
});
