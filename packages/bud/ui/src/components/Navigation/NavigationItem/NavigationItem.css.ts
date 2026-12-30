import { text, vars } from '@bud-design/tokens';
import { createVar, globalStyle, style } from '@vanilla-extract/css';
import { hoverTiming } from '../../../interactions/Hover/Hover.css';
import {
  pressedAttribute,
  pressedStyle,
  pressMedia,
  pressRest,
  pressTransition,
} from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';
import {
  iconHoverLiftStyle,
  iconHoverMedia,
  iconHoverTransition,
  labelHoverLiftStyle,
} from './Interaction/NavigationIconMotion.css';

const { color, radius, spacing, typography } = vars;
const rowPressedBackground = createVar();

export const surface = style([
  text.navigation.default,
  {
    '@layer': {
      [componentLayer]: {
        color: color.text.default,
        textDecoration: 'none',
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: spacing['3xs'],
          },
        },
      },
    },
  },
]);

export const horizontal = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-grid',
      paddingBlock: spacing.xs,
      borderRadius: radius.none,
      whiteSpace: 'nowrap',
      transition: `color ${hoverTiming}, font-weight ${hoverTiming}`,
      selectors: {
        '&[aria-current]': {
          color: color.text.selected,
          fontWeight: typography.navigation.selected.weight,
        },
      },
      '@media': {
        '(hover: hover)': {
          selectors: { '&:hover': { fontWeight: typography.navigation.selected.weight } },
        },
      },
    },
  },
});

const horizontalSlot = style({ gridArea: '1 / 1' });

// 굵은 라벨의 너비를 미리 확보해 Hover나 현재 위치 변경 시 옆 링크가 움직이지 않게 한다.
export const horizontalReserve = style([
  horizontalSlot,
  { visibility: 'hidden', fontWeight: typography.navigation.selected.weight },
]);

const panelItem = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      boxSizing: 'border-box',
      backgroundColor: color.bg.default,
      transition: `background-color ${hoverTiming}`,
      selectors: { '&[aria-current]': { backgroundColor: color.bg.secondary } },
      '@media': {
        '(hover: hover)': {
          selectors: {
            '&:where(:any-link:not([aria-current])):hover': { backgroundColor: color.bg.hover },
          },
        },
      },
    },
  },
});

export const row = style([
  panelItem,
  {
    '@layer': {
      [componentLayer]: {
        inlineSize: '100%',
        minBlockSize: spacing['3xl'],
        padding: spacing.xs,
        gap: spacing.xs,
        borderRadius: radius.xs,
        vars: { [rowPressedBackground]: color.bg.pressed },
        selectors: {
          '&[aria-current]': {
            color: color.text.selected,
            fontWeight: typography.navigation.selected.weight,
            vars: { [rowPressedBackground]: color.bg.secondaryPressed },
          },
          [`&:any-link[${pressedAttribute}]`]: { backgroundColor: rowPressedBackground },
        },
        '@media': {
          '(hover: hover) and (pointer: fine)': {
            selectors: { '&:any-link:active': { backgroundColor: rowPressedBackground } },
          },
        },
      },
    },
  },
]);

export const rowLabel = style({ flex: '1 1 auto', minInlineSize: 0, overflowWrap: 'anywhere' });

export const rowIcon = style({
  display: 'grid',
  placeItems: 'center',
  inlineSize: spacing.lg,
  blockSize: spacing.lg,
  flexShrink: 0,
});

export const rowLeadingIcon = style([rowIcon]);

export const rowTrailingIcon = style([rowIcon]);

globalStyle(`${rowIcon} > svg`, {
  '@layer': {
    [componentLayer]: {
      inlineSize: '100%',
      blockSize: '100%',
      transformOrigin: 'center',
    },
  },
});

globalStyle(`${rowLeadingIcon} > svg`, {
  '@layer': {
    [componentLayer]: {
      transition: iconHoverTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${rowTrailingIcon} > svg`, {
  '@layer': {
    [componentLayer]: {
      transition: iconHoverTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${row}:any-link:hover ${rowLeadingIcon} > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

globalStyle(`${row}:any-link:hover ${rowTrailingIcon} > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: {
          transform: `translateX(${spacing['3xs']})`,
        },
      },
    },
  },
});

export const icon = style([
  panelItem,
  {
    '@layer': {
      [componentLayer]: {
        inlineSize: spacing['3xl'],
        blockSize: spacing['3xl'],
        justifyContent: 'center',
        flexShrink: 0,
        borderRadius: radius.md,
      },
    },
  },
]);

export const pressArtwork = style({
  '@layer': {
    [componentLayer]: {
      ...pressRest,
      transition: pressTransition,
      '@media': {
        [pressMedia.touch]: {
          selectors: {
            [`:is(${horizontal}, ${row}, ${icon}):any-link[${pressedAttribute}] &`]: pressedStyle,
          },
        },
        [pressMedia.pointer]: {
          selectors: {
            [`:is(${horizontal}, ${row}, ${icon}):any-link:active &`]: pressedStyle,
          },
        },
      },
    },
  },
});

export const horizontalLabel = style([horizontalSlot, pressArtwork]);

export const rowLabelArtwork = style([
  pressArtwork,
  {
    display: 'inline-block',
    maxInlineSize: '100%',
    '@layer': {
      [componentLayer]: {
        transition: `${pressTransition}, ${iconHoverTransition}`,
        '@media': {
          [iconHoverMedia]: {
            selectors: { [`${row}:any-link:hover &`]: labelHoverLiftStyle },
          },
        },
      },
    },
  },
]);

export const iconArtwork = style([pressArtwork, { display: 'grid', placeItems: 'center' }]);

globalStyle(`${iconArtwork} > svg`, {
  '@layer': {
    [componentLayer]: {
      transformOrigin: 'center',
      transition: iconHoverTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${icon}:any-link:hover ${iconArtwork} > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

export const unavailable = style({
  '@layer': { [componentLayer]: { color: color.text.secondary } },
});

export const statusLabel = style([
  text.caption.caption2,
  {
    '@layer': {
      [componentLayer]: {
        paddingInline: spacing['2xs'],
        borderRadius: radius.xs,
        backgroundColor: color.bg.hover,
        color: color.text.secondary,
        whiteSpace: 'nowrap',
      },
    },
  },
]);

export const visuallyHidden = style({
  position: 'absolute',
  inlineSize: 1,
  blockSize: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
});
