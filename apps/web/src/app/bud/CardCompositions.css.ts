import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

export const podium = style({
  background: `linear-gradient(to top, ${vars.color.bg.default}, #dae6ff)`,
  borderRadius: `${vars.radius.full} ${vars.radius.full} ${vars.radius.lg} ${vars.radius.lg}`,
});

export const serviceCard = style({});

globalStyle(`${serviceCard} > div`, {
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  borderRadius: vars.radius['2xl'],
  boxShadow: vars.shadow.chatCard,
});

export const serviceIllustration = style({});
globalStyle(`${serviceIllustration} > path`, { fill: 'inherit' });

export const preview = style({
  position: 'relative',
  width: '100%',
  height: '31rem',
  containerType: 'inline-size',
  '@media': {
    '(min-width: 40rem)': { height: '48rem' },
  },
});

const narrow = '(max-width: 36rem)';
globalStyle(`${preview} [role="dialog"]`, {
  '@container': {
    [narrow]: {
      gridTemplateColumns: '3rem 1fr 3rem',
      gridTemplateRows: 'minmax(0, 1fr) 3rem',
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
