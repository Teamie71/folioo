import { text, vars } from '@bud-design/tokens';
import { style, styleVariants } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';
import { modalPanelShadow } from '../Modal/Modal.css';

const desktop = 'screen and (min-width: 48rem)';
const mobile = 'screen and (width < 48rem)';
const panelHeight = `calc(100dvh - ${vars.spacing.md} - ${vars.spacing.md})`;
const profileCloseSize = `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`;
const desktopTitle = vars.typography.header.h5;
const mobileTraitsTitle = vars.typography.body.body2.bold;

export const kakaoConnectOverlay = style({
  '@layer': {
    [componentLayer]: {
      maxWidth: '100dvw',
      gridTemplateColumns: 'minmax(0, 1fr)',
    },
  },
});

export const panel = style({
  '@layer': {
    [componentLayer]: {
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xl,
      boxSizing: 'border-box',
      width: '100%',
      maxHeight: panelHeight,
      overflow: 'hidden',
      selectors: {
        '&[data-scroll-panel]': {
          overflowY: 'auto',
          overscrollBehaviorY: 'contain',
        },
      },
      borderRadius: vars.radius['2xl'],
      backgroundColor: vars.color.bg.default,
      color: vars.color.text.default,
      boxShadow: modalPanelShadow,
    },
  },
});

export const layouts = styleVariants({
  profile: {
    '@layer': {
      [componentLayer]: {
        maxWidth: '38rem',
        padding: vars.spacing.xl,
        '@media': {
          [desktop]: {
            padding: vars.spacing['3xl'],
          },
        },
      },
    },
  },
  'type-traits': {
    '@layer': {
      [componentLayer]: {
        maxWidth: '19.5rem',
        height: '28.25rem',
        padding: vars.spacing.lg,
        gap: vars.spacing.md,
        '@media': {
          [desktop]: {
            maxWidth: '43.125rem',
            height: 'auto',
          },
        },
      },
    },
  },
  'feedback-submitted': {
    '@layer': {
      [componentLayer]: {
        maxWidth: '40rem',
        gap: `calc(${vars.spacing.xl} + ${vars.spacing['2xs']})`,
        paddingInline: vars.spacing.xl,
        paddingBlock: `min(${vars.spacing['3xl']}, 12dvh)`,
        textAlign: 'center',
        '@media': {
          [desktop]: {
            paddingInline: vars.spacing['5xl'],
            paddingBlock: `min(${vars.spacing['4xl']}, 12dvh)`,
          },
        },
      },
    },
  },
  'kakao-connect': {
    '@layer': {
      [componentLayer]: {
        width: 'max-content',
        minWidth: 'min(100%, 30.125rem)',
        maxWidth: 'min(100%, 31.5rem)',
        gap: vars.spacing.lg,
        paddingInline: vars.spacing['5xl'],
        paddingBlock: vars.spacing['4xl'],
        textAlign: 'center',
      },
    },
  },
});

export const header = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      gap: vars.spacing.sm,
    },
  },
});

export const icon = style({
  '@layer': {
    [componentLayer]: {
      alignSelf: 'center',
    },
  },
});

export const heading = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xs,
    },
  },
});

export const title = style({
  '@layer': {
    [componentLayer]: {
      margin: vars.spacing.none,
      overflowWrap: 'anywhere',
      whiteSpace: 'pre-line',
    },
  },
});

const traitsTitle = style({
  '@layer': {
    [componentLayer]: {
      paddingInlineEnd: vars.spacing['2xl'],
      fontFamily: `${vars.typography.font.default}, -apple-system, BlinkMacSystemFont, system-ui, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`,
      fontSize: mobileTraitsTitle.size,
      fontWeight: mobileTraitsTitle.weight,
      lineHeight: mobileTraitsTitle.lineHeight,
      letterSpacing: mobileTraitsTitle.letterSpacing,
      '@media': {
        [desktop]: {
          fontSize: desktopTitle.size,
          fontWeight: desktopTitle.weight,
          lineHeight: desktopTitle.lineHeight,
          letterSpacing: desktopTitle.letterSpacing,
        },
      },
    },
  },
});

const profileTitle = style([
  text.header.h4,
  {
    '@layer': {
      [componentLayer]: {
        '@media': {
          [mobile]: {
            paddingInlineEnd: vars.spacing['2xl'],
          },
        },
      },
    },
  },
]);

const feedbackTitle = style([
  text.header.h3,
  {
    '@layer': {
      [componentLayer]: {
        '@media': {
          [mobile]: {
            paddingInline: vars.spacing.xl,
          },
        },
      },
    },
  },
]);

export const titles = {
  profile: profileTitle,
  'type-traits': traitsTitle,
  'feedback-submitted': feedbackTitle,
  'kakao-connect': text.header.h5,
};

export const description = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        margin: vars.spacing.none,
        color: vars.color.text.secondary,
        overflowWrap: 'anywhere',
        whiteSpace: 'pre-line',
      },
    },
  },
]);

export const body = style({
  '@layer': {
    [componentLayer]: {
      flex: '1 1 auto',
      minWidth: 0,
      minHeight: 0,
      overflowY: 'auto',
      overscrollBehaviorY: 'contain',
      overflowWrap: 'anywhere',
      selectors: {
        [`${panel}[data-scroll-panel] > &`]: {
          flex: '0 0 auto',
          overflowY: 'visible',
        },
        '&:focus-visible': {
          outline: `2px solid ${vars.color.border.focus}`,
          outlineOffset: `calc(-1 * ${vars.spacing['3xs']})`,
        },
      },
    },
  },
});

const traitsBody = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
        gap: vars.spacing.sm,
      },
    },
  },
]);

export const bodies = {
  profile: text.body.body1.regular,
  'type-traits': traitsBody,
  'feedback-submitted': text.body.body2.regular,
  'kakao-connect': text.caption.caption1.regular,
};

export const footer = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      gap: vars.spacing.lg,
    },
  },
});

export const closeIcon = style({
  '@layer': {
    [componentLayer]: {
      width: '100%',
      height: '100%',
    },
  },
});

export const closeButtons = styleVariants({
  profile: {
    '@layer': {
      [componentLayer]: {
        top: vars.spacing.md,
        right: vars.spacing.md,
        width: profileCloseSize,
        height: profileCloseSize,
      },
    },
  },
  'type-traits': {
    '@layer': {
      [componentLayer]: {
        top: vars.spacing.md,
        right: vars.spacing.md,
        color: vars.color.icon.default,
        '@media': {
          [mobile]: {
            right: vars.spacing.sm,
            color: vars.color.icon.defaultHover,
          },
        },
      },
    },
  },
  'feedback-submitted': {
    '@layer': {
      [componentLayer]: {
        top: vars.spacing.md,
        right: vars.spacing.md,
      },
    },
  },
  'kakao-connect': {},
});
