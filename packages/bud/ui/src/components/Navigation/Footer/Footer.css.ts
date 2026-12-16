import { vars } from '@bud-design/tokens';
import { type StyleRule, globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { pressable, pressTransition } from '../../../interactions/Press/Press.css';
import { componentLayer } from '../../../layers.css';
import {
  iconHoverLiftStyle,
  iconHoverMedia,
  iconHoverRestTransition,
} from '../NavigationItem/Interaction/NavigationIconMotion.css';

const { color, radius, spacing, typography } = vars;

const DESKTOP_MEDIA = '(min-width: 768px)';
const maxWidthValue = 'var(--bud-footer-max-width, 66rem)';

const typo = (token: {
  size: string;
  weight: string;
  lineHeight: string;
  letterSpacing: string;
}) => ({
  fontSize: token.size,
  fontWeight: token.weight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});

export const layout = styleVariants({
  responsive: {},
  desktop: {},
  mobile: {},
});

function onDesktop(rule: StyleRule): Pick<StyleRule, 'selectors' | '@media'> {
  return {
    selectors: {
      [`${layout.desktop} &`]: rule,
    },
    '@media': {
      [DESKTOP_MEDIA]: {
        selectors: {
          [`${layout.responsive} &`]: rule,
        },
      },
    },
  };
}

export const root = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      inlineSize: '100%',
      backgroundColor: color.bg.hover,
      color: color.text.default,
      fontFamily: `${typography.font.default}, sans-serif`,
      paddingTop: spacing['3xl'],
      paddingBottom: spacing.lg,
      paddingInline: spacing.md,
      selectors: {
        [`&${layout.desktop}`]: {
          paddingTop: spacing.lg,
          paddingBottom: spacing['3xl'],
          paddingInline: spacing.xl,
        },
      },
      '@media': {
        [DESKTOP_MEDIA]: {
          selectors: {
            [`&${layout.responsive}`]: {
              paddingTop: spacing.lg,
              paddingBottom: spacing['3xl'],
              paddingInline: spacing.xl,
            },
          },
        },
      },
    },
  },
});

export const inner = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      inlineSize: '100%',
      maxInlineSize: maxWidthValue,
      marginInline: 'auto',
      display: 'flex',
      flexDirection: 'column',
    },
  },
});

export const serviceArea = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) auto',
      alignItems: 'center',
      columnGap: spacing.md,
      ...onDesktop({
        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        columnGap: spacing['5xl'],
        rowGap: spacing.md,
      }),
    },
  },
});

export const serviceTitle = style({
  '@layer': {
    [componentLayer]: {
      gridColumn: 1,
      gridRow: 1,
      margin: 0,
      color: color.text.default,
      whiteSpace: 'nowrap',
      ...typo(typography.caption.caption1.bold),
      ...onDesktop({
        ...typo(typography.body.body2.bold),
      }),
    },
  },
});

export const serviceNav = style({
  '@layer': {
    [componentLayer]: {
      gridColumn: '1 / -1',
      gridRow: 2,
      marginTop: spacing.xs,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: spacing.xs,
      ...typo(typography.caption.caption1.regular),
      ...onDesktop({
        gridColumn: 2,
        gridRow: 1,
        marginTop: 0,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: spacing['5xl'],
        rowGap: spacing.xs,
        ...typo(typography.body.body2.regular),
      }),
    },
  },
});

export const feedbackSlot = style({
  '@layer': {
    [componentLayer]: {
      gridColumn: 2,
      gridRow: 1,
      justifySelf: 'end',
      ...onDesktop({
        gridColumn: 3,
      }),
    },
  },
});

export const textLink = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-block',
        color: color.text.default,
        textDecoration: 'none',
        borderRadius: radius['2xs'],
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
        transition: pressTransition,
        selectors: {
          '&:focus-visible': {
            outline: `1.5px solid ${color.border.focus}`,
            outlineOffset: spacing['3xs'],
          },
        },
        '@media': {
          '(hover: hover)': {
            selectors: {
              '&:hover': {
                textDecoration: 'underline',
                textUnderlineOffset: '2px',
              },
            },
          },
        },
      },
    },
  },
]);

export const divider = style({
  '@layer': {
    [componentLayer]: {
      inlineSize: '100%',
      border: 0,
      borderTop: `1px solid ${color.border.divider}`,
      marginTop: spacing.xl,
      marginBottom: spacing.lg,
      marginInline: 0,
      ...onDesktop({
        marginTop: spacing.lg,
        marginBottom: spacing.lg,
      }),
    },
  },
});

export const companyArea = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: spacing.lg,
      ...onDesktop({
        gap: spacing.md,
      }),
    },
  },
});

export const brandRow = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
  },
});

export const brandLink = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        flexShrink: 0,
        borderRadius: radius.xs,
        textDecoration: 'none',
        WebkitTapHighlightColor: 'transparent',
        transition: pressTransition,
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

export const brandLogo = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      blockSize: spacing.xl,
      inlineSize: 'auto',
      ...onDesktop({
        blockSize: spacing['2xl'],
      }),
    },
  },
});

export const socialLink = style([
  pressable,
  {
    '@layer': {
      [componentLayer]: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        inlineSize: spacing['3xl'],
        blockSize: spacing['3xl'],
        borderRadius: radius.full,
        backgroundColor: color.bg.default,
        textDecoration: 'none',
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
        transition: `background-color 120ms ease-out, ${pressTransition}`,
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

globalStyle(`${socialLink} > svg`, {
  '@layer': {
    [componentLayer]: {
      transformOrigin: 'center',
      transition: iconHoverRestTransition,
      '@media': {
        '(prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      },
    },
  },
});

globalStyle(`${socialLink}:hover > svg`, {
  '@layer': {
    [componentLayer]: {
      '@media': {
        [iconHoverMedia]: iconHoverLiftStyle,
      },
    },
  },
});

export const companyInfo = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: spacing.xs,
      color: color.text.default,
      ...typo(typography.caption.caption2),
      ...onDesktop({
        ...typo(typography.caption.caption1.regular),
      }),
    },
  },
});

export const companyRow = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: spacing.lg,
      rowGap: spacing.xs,
      ...onDesktop({
        columnGap: spacing.xl,
      }),
    },
  },
});

export const companyItem = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      overflowWrap: 'anywhere',
      wordBreak: 'keep-all',
    },
  },
});

export const desktopOnly = style({
  '@layer': {
    [componentLayer]: {
      display: 'none',
      ...onDesktop({
        display: 'flex',
      }),
    },
  },
});

export const mobileOnly = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      ...onDesktop({
        display: 'none',
      }),
    },
  },
});

export const policyArea = style({
  '@layer': {
    [componentLayer]: {
      marginTop: spacing['3xl'],
      display: 'flex',
      flexDirection: 'column',
      gap: spacing.sm,
    },
  },
});

export const policyNav = style({
  '@layer': {
    [componentLayer]: {
      overflow: 'hidden',
      // 포커스 링(outline 1.5px + offset 2px)은 보존하고, 줄 맨 앞 항목의 가상 구분선만 클리핑한다.
      padding: spacing['2xs'],
      margin: `calc(${spacing['2xs']} * -1)`,
    },
  },
});

export const policyList = style({
  '@layer': {
    [componentLayer]: {
      listStyle: 'none',
      margin: 0,
      padding: 0,
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: `calc(${spacing.sm} * 2 + 1px)`,
      rowGap: spacing.xs,
      ...typo(typography.caption.caption2),
      ...onDesktop({
        columnGap: `calc(${spacing.lg} * 2 + 1px)`,
        rowGap: spacing.xs,
        ...typo(typography.body.body2.regular),
      }),
    },
  },
});

export const policyItem = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      selectors: {
        '&::before': {
          content: '""',
          position: 'absolute',
          insetInlineStart: `calc((${spacing.sm} + 0.5px) * -1)`,
          top: '50%',
          transform: 'translateY(-50%)',
          inlineSize: '1px',
          blockSize: typography.caption.caption1.regular.size,
          backgroundColor: color.border.divider,
          pointerEvents: 'none',
        },
        [`${layout.desktop} &::before`]: {
          insetInlineStart: `calc((${spacing.lg} + 0.5px) * -1)`,
          blockSize: spacing.lg,
        },
      },
      '@media': {
        [DESKTOP_MEDIA]: {
          selectors: {
            [`${layout.responsive} &::before`]: {
              insetInlineStart: `calc((${spacing.lg} + 0.5px) * -1)`,
              blockSize: spacing.lg,
            },
          },
        },
      },
    },
  },
});

export const policyLinkEmphasis = style({
  '@layer': {
    [componentLayer]: {
      fontWeight: typography.caption.caption1.bold.weight,
      ...onDesktop({
        fontWeight: typography.body.body2.bold.weight,
      }),
    },
  },
});

export const copyright = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      color: color.text.default,
      ...typo(typography.caption.caption1.regular),
    },
  },
});
