import { vars } from '@bud-design/tokens';
import { createVar, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';
import {
  pressedAttribute,
  pressedStyle,
  pressMedia,
  pressRest,
  pressTransition,
} from '../../../interactions/Press/Press.css';

const s = vars.spacing;
const c = vars.color;
const body = vars.typography.body.body2;
const offset = createVar();
const indicatorColor = createVar();
const indicatorRadius = createVar();
const selectedLabelColor = createVar();
const selectedDisabledShadow = createVar();
// The individual translate is applied before scale, so press never scales the travel distance.
const movement = `translate 200ms ease-in-out, ${pressTransition}`;

const font = (token: typeof body.regular) => ({
  fontSize: token.size,
  fontWeight: token.weight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});

const focusRing = {
  outline: `1.5px solid ${c.border.focus}`,
  outlineOffset: s['3xs'],
};

const switchEdge = s['2xs'];
const thumbSize = s.lg;
const thumbTravel = s.xl;

const hiddenInput = style({
  '@layer': {
    [componentLayer]: {
      position: 'absolute',
      width: 1,
      height: 1,
      opacity: 0,
      clipPath: 'inset(50%)',
      overflow: 'hidden',
    },
  },
});

export const switchInput = style([hiddenInput, {}]);
export const radioInput = style([hiddenInput, {}]);

export const switchRoot = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      flexDirection: 'column',
      gap: s['2xs'],
      color: c.text.default,
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      selectors: { '&[data-disabled]': { color: c.text.unactive } },
    },
  },
});

export const switchLabel = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: s.md,
      cursor: 'pointer',
      WebkitTapHighlightColor: 'transparent',
      selectors: { [`${switchRoot}[data-disabled] &`]: { cursor: 'not-allowed' } },
    },
  },
});

export const switchLabelText = style({ '@layer': { [componentLayer]: font(body.regular) } });
export const description = style({
  '@layer': { [componentLayer]: font(vars.typography.caption.caption1.regular) },
});

export const track = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      flexShrink: 0,
      boxSizing: 'border-box',
      width: `calc(${thumbSize} + ${thumbTravel} + 2 * ${switchEdge})`,
      height: `calc(${thumbSize} + 2 * ${switchEdge})`,
      padding: switchEdge,
      borderRadius: vars.radius.full,
      backgroundColor: c.bg.unactive,
      transition: 'background-color 150ms ease-out',
      selectors: {
        [`${switchInput}:checked ~ &`]: { backgroundColor: c.bg.primary },
        [`${switchInput}:disabled ~ &`]: {
          backgroundColor: c.bg.subtle,
          boxShadow: `inset 0 0 0 1px ${c.border.divider}`,
        },
        [`${switchInput}:focus-visible ~ &`]: focusRing,
      },
    },
  },
});

export const thumb = style({
  '@layer': {
    [componentLayer]: {
      ...pressRest,
      width: thumbSize,
      height: thumbSize,
      borderRadius: vars.radius.full,
      backgroundColor: c.bg.default,
      selectors: {
        [`${switchInput}:checked ~ ${track} &`]: { translate: thumbTravel },
        [`${switchInput}:checked ~ ${track} &:dir(rtl)`]: {
          translate: `calc(-1 * ${thumbTravel})`,
        },
        [`${switchInput}:disabled ~ ${track} &`]: { backgroundColor: c.bg.unselected },
      },
      '@media': {
        [pressMedia.touch]: {
          transition: movement,
          selectors: {
            [`${switchLabel}[${pressedAttribute}] ${switchInput}:enabled ~ ${track} &`]:
              pressedStyle,
          },
        },
        [pressMedia.pointer]: {
          selectors: { [`${switchInput}:enabled:active ~ ${track} &`]: pressedStyle },
        },
      },
    },
  },
});

export const option = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      minWidth: 0,
      margin: 0,
      background: 'transparent',
      color: c.text.secondary,
      cursor: 'pointer',
      textAlign: 'center',
      overflowWrap: 'anywhere',
      fontFamily: 'inherit',
      WebkitTapHighlightColor: 'transparent',
      selectors: { '&:focus-visible': { outline: 'none' } },
    },
  },
});

export const group = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      position: 'relative',
      isolation: 'isolate',
      display: 'inline-grid',
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      maxWidth: '100%',
      verticalAlign: 'middle',
      borderRadius: indicatorRadius,
      backgroundColor: c.bg.unselected,
      fontFamily: `${vars.typography.font.default}, sans-serif`,
      selectors: {
        '&[data-disabled]': { backgroundColor: c.bg.subtle },
        [`&:has(> ${option}:focus-visible, > ${option} > ${radioInput}:focus-visible)`]: focusRing,
      },
    },
  },
});

export const appearance = styleVariants({
  segmented: {
    '@layer': {
      [componentLayer]: {
        vars: {
          [offset]: s.none,
          [indicatorColor]: c.bg.primary,
          [indicatorRadius]: vars.radius.sm,
          [selectedLabelColor]: c.text.inverse,
          [selectedDisabledShadow]: 'none',
        },
      },
    },
  },
  pill: {
    '@layer': {
      [componentLayer]: {
        width: '100%',
        vars: {
          [offset]: s['2xs'],
          [indicatorColor]: c.bg.default,
          [indicatorRadius]: vars.radius.full,
          [selectedLabelColor]: c.text.selected,
          [selectedDisabledShadow]: `inset 0 0 0 1px ${c.border.divider}`,
        },
      },
    },
  },
});

export const optionAppearance = styleVariants(
  {
    segmented: {
      '@layer': {
        [componentLayer]: {
          ...font(vars.typography.caption.caption1.semibold),
          padding: `${s['2xs']} ${s.lg}`,
        },
      },
    },
    pill: {
      '@layer': {
        [componentLayer]: {
          ...font(body.semibold),
          paddingBlock: `calc(${s.xs} + ${offset})`,
          paddingInline: s['3xl'],
        },
      },
    },
  },
  (rules, appearance) => [
    option,
    {
      '@layer': {
        [componentLayer]: {
          ...rules['@layer'][componentLayer],
          selectors: {
            // Include the Pill track inset in the option's hit area while keeping its label centered on the selection.
            ...(appearance === 'pill' && {
              '&:first-child': { paddingInlineStart: `calc(${s['3xl']} + ${offset})` },
              '&:nth-child(2)': { paddingInlineEnd: `calc(${s['3xl']} + ${offset})` },
            }),
            '&[data-selected]': { color: selectedLabelColor },
            [`${group}[data-disabled] &`]: { color: c.text.unactive, cursor: 'not-allowed' },
          },
          '@media': {
            '(hover: hover) and (pointer: fine)': {
              selectors: {
                [`${group}:not([data-disabled]) &:not([data-selected]):hover`]: {
                  color: c.text.default,
                },
              },
            },
          },
        },
      },
    },
  ],
);

const enabledGroup = `${group}:not([data-disabled])`;

// The same surface moves between options. Press changes its scale independently of position.
export const selection = style({
  '@layer': {
    [componentLayer]: {
      ...pressRest,
      position: 'absolute',
      insetBlock: offset,
      insetInlineStart: offset,
      width: `calc(50% - ${offset})`,
      borderRadius: indicatorRadius,
      backgroundColor: indicatorColor,
      pointerEvents: 'none',
      selectors: {
        [`${group}[data-disabled] &`]: {
          backgroundColor: c.bg.unselected,
          boxShadow: selectedDisabledShadow,
        },
        [`${group}[data-selected-index="1"] &`]: { translate: '100%' },
        [`${group}[data-selected-index="1"] &:dir(rtl)`]: { translate: '-100%' },
      },
      '@media': {
        [pressMedia.touch]: {
          transition: movement,
          selectors: { [`${enabledGroup} > ${option}[${pressedAttribute}] ~ &`]: pressedStyle },
        },
        [pressMedia.pointer]: {
          selectors: {
            [`${enabledGroup} > ${option}:is(:active, :has(> ${radioInput}:active)) ~ &`]:
              pressedStyle,
          },
        },
      },
    },
  },
});
