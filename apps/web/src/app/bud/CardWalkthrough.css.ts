import { text, vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

const { color, radius, spacing } = vars;
const sectionGap = spacing['3xl'];
const mediaHeight = '11.5rem';
const tabLineHeight = '3px';

export const card = style({
  width: '100%',
  maxWidth: '22.5rem',
});

globalStyle(`${card} > div`, { borderRadius: 0, boxShadow: 'none' });

export const stage = style({
  position: 'relative',
  isolation: 'isolate',
  overflow: 'hidden',
  minHeight: '34.875rem',
  paddingBlockStart: '4.0625rem',
  backgroundColor: color.bg.default,
  textAlign: 'center',
});

export const mediaGlow = style({
  position: 'absolute',
  insetInline: 0,
  top: '12.5rem',
  height: '13.5rem',
  pointerEvents: 'none',
  backgroundImage:
    'linear-gradient(180deg, rgba(255, 255, 255, 0), #c4ccff 50%, rgba(255, 255, 255, 0))',
  opacity: 0.8,
  filter: 'blur(50px)',
});

export const heading = style([
  text.caption.caption1.bold,
  {
    position: 'absolute',
    insetInline: 0,
    top: spacing.lg,
    lineHeight: 1.3,
    color: color.text.secondary,
  },
]);

export const tabs = style({ position: 'relative' });

globalStyle(`${tabs} [role="tabpanel"]`, { backgroundColor: 'transparent' });

globalStyle(`${tabs} [role="tablist"]`, { boxShadow: 'none' });
globalStyle(`${tabs} [role="tab"]`, {
  borderBlockEnd: `${tabLineHeight} solid ${color.bg.hover}`,
  transition: 'none',
});
globalStyle(`${tabs} [role="tab"][aria-selected="false"]`, {
  color: color.border.divider,
});
globalStyle(`${tabs} [role="tab"][aria-selected="true"]`, {
  borderBlockEndColor: color.border.primary,
});
globalStyle(`${tabs} [role="tablist"] > span[aria-hidden="true"]`, {
  display: 'none',
});

export const panel = style({
  paddingInline: spacing.md,
  paddingBlockStart: `calc(${sectionGap} - ${tabLineHeight})`,
});

export const stepHeader = style({
  display: 'grid',
  gridTemplateColumns: '28px minmax(0, 1fr) 28px',
  alignItems: 'center',
  minHeight: '28px',
  marginInline: spacing.xl,
  marginBlockEnd: sectionGap,
});

export const title = style([
  text.header.h5,
  { gridArea: '1 / 2', color: color.text.selected },
]);

const arrowButton = style({
  position: 'relative',
  width: '28px',
  height: '28px',
  borderRadius: radius.full,
  background: `linear-gradient(135deg, ${color.bg.default}, #f2f2f2)`,
  boxShadow: `0 2px 4px ${vars.shadowColor.overlay}`,
  '::before': {
    content: '""',
    position: 'absolute',
    inset: '1px',
    borderRadius: 'inherit',
    backgroundColor: `color-mix(in srgb, ${color.bg.default} 60%, transparent)`,
  },
});
globalStyle(`${arrowButton} > span`, { position: 'relative' });

export const previous = style([arrowButton, { gridArea: '1 / 1' }]);
export const next = style([arrowButton, { gridArea: '1 / 3' }]);
export const arrowPrevious = style({ rotate: '180deg' });

export const mediaSpace = style({ height: mediaHeight });

export const track = style({
  position: 'absolute',
  insetInline: spacing.md,
  top: '13.625rem',
  height: mediaHeight,
  display: 'flex',
  overflowX: 'auto',
  overflowY: 'hidden',
  scrollSnapType: 'x mandatory',
  scrollbarWidth: 'none',
  overscrollBehaviorX: 'contain',
});

export const slide = style({
  flex: '0 0 100%',
  minWidth: 0,
  height: '100%',
  scrollSnapAlign: 'start',
});

export const video = style({ height: '100%' });

export const description = style([
  text.caption.caption1.regular,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '3.25rem',
    marginBlockStart: sectionGap,
    color: color.text.default,
    overflowWrap: 'normal',
  },
]);
