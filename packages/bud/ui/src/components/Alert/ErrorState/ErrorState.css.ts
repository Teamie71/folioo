import { vars } from '@bud-design/tokens';
import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { display, header, body, caption } = vars.typography;

type TypoToken = {
  size: string;
  weight: string;
  lineHeight: string;
  letterSpacing: string;
};

const typo = ({ size, weight, lineHeight, letterSpacing }: TypoToken) => ({
  fontSize: size,
  fontWeight: weight,
  lineHeight,
  letterSpacing,
});

const rootBase = style({
  '@layer': {
    [componentLayer]: {
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      minWidth: 0,
      fontFamily: `${vars.typography.font.default}, sans-serif`,
    },
  },
});

export const root = styleVariants(
  {
    sectionCenter: {
      alignItems: 'center' as const,
      textAlign: 'center' as const,
      gap: vars.spacing.xl,
    },
    sectionStart: {
      alignItems: 'flex-start' as const,
      textAlign: 'left' as const,
      gap: vars.spacing.xl,
    },
    chat: {
      alignItems: 'flex-start' as const,
      textAlign: 'left' as const,
      gap: vars.spacing.xs,
    },
    chatCenter: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      textAlign: 'center' as const,
      gap: vars.spacing.sm,
    },
    pageDesktop: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      textAlign: 'center' as const,
      backgroundColor: vars.color.bg.default,
      gap: vars.spacing['3xl'],
      paddingInline: vars.spacing.xl,
      paddingBlock: vars.spacing['3xl'],
    },
    pageMobile: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      textAlign: 'center' as const,
      backgroundColor: vars.color.bg.default,
      gap: vars.spacing.xl,
      paddingInline: vars.spacing.md,
      paddingBlock: vars.spacing.xl,
    },
  },
  (variant) => [
    rootBase,
    {
      '@layer': {
        [componentLayer]: variant,
      },
    },
  ],
);

export const visual = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
  },
});

const defaultLogoBase = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.2,
    },
  },
});

export const defaultLogo = styleVariants(
  {
    desktop: { width: '150px', height: '150px' },
    mobile: { width: '80px', height: '80px' },
  },
  (size) => [
    defaultLogoBase,
    {
      '@layer': {
        [componentLayer]: size,
      },
    },
  ],
);

export const defaultChatIcon = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      width: vars.spacing.xl,
      height: vars.spacing.xl,
    },
  },
});

export const inlineHeader = style({
  '@layer': {
    [componentLayer]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: vars.spacing.xs,
      maxWidth: '100%',
    },
  },
});

const sectionTextGroupBase = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing['2xs'],
      maxWidth: '100%',
    },
  },
});

export const sectionTextGroup = styleVariants(
  {
    center: { alignItems: 'center' },
    start: { alignItems: 'flex-start' },
  },
  (align) => [
    sectionTextGroupBase,
    {
      '@layer': {
        [componentLayer]: align,
      },
    },
  ],
);

const textBase = style({
  '@layer': {
    [componentLayer]: {
      margin: 0,
      maxWidth: '100%',
      whiteSpace: 'pre-line',
      wordBreak: 'keep-all',
      overflowWrap: 'anywhere',
    },
  },
});

export const tone = styleVariants(
  {
    default: vars.color.text.default,
    secondary: vars.color.text.secondary,
  },
  (color) => ({
    '@layer': {
      [componentLayer]: { color },
    },
  }),
);

export const message = styleVariants(
  {
    sectionS: caption.caption1.regular,
    sectionM: header.h5,
    chat: body.body2.regular,
    chatCenter: body.body2.semibold,
    pageDesktop: display,
    pageMobile: header.h4,
  },
  (token) => [
    textBase,
    {
      '@layer': {
        [componentLayer]: typo(token),
      },
    },
  ],
);

const descriptionBase = style([
  textBase,
  {
    '@layer': {
      [componentLayer]: {
        display: 'flex',
        flexDirection: 'column',
      },
    },
  },
]);

globalStyle(`${descriptionBase} p`, {
  '@layer': {
    [componentLayer]: {
      margin: 0,
    },
  },
});

globalStyle(`${descriptionBase} a`, {
  '@layer': {
    [componentLayer]: {
      color: vars.color.text.link,
      textDecoration: 'underline',
      textUnderlineOffset: '0.25em',
      borderRadius: vars.radius['2xs'],
    },
  },
});

globalStyle(`${descriptionBase} a:focus-visible`, {
  '@layer': {
    [componentLayer]: {
      outline: `2px solid ${vars.color.border.focus}`,
      outlineOffset: '2px',
    },
  },
});

export const description = styleVariants(
  {
    sectionS: caption.caption1.regular,
    sectionM: body.body2.regular,
    chat: body.body2.regular,
    chatCenter: body.body2.semibold,
    pageDesktop: body.body1.regular,
    pageMobile: caption.caption1.regular,
  },
  (token) => [
    descriptionBase,
    {
      '@layer': {
        [componentLayer]: typo(token),
      },
    },
  ],
);

const actionAreaBase = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexDirection: 'column',
      gap: vars.spacing.xs,
      width: '100%',
      maxWidth: '100%',
    },
  },
});

export const actionArea = styleVariants(
  {
    center: { alignItems: 'center' },
    start: { alignItems: 'flex-start' },
  },
  (align) => [
    actionAreaBase,
    {
      '@layer': {
        [componentLayer]: align,
      },
    },
  ],
);

const actionsBase = style({
  '@layer': {
    [componentLayer]: {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: vars.spacing.xs,
      width: '100%',
      maxWidth: '100%',
    },
  },
});

export const actions = styleVariants(
  {
    center: { justifyContent: 'center' },
    start: { justifyContent: 'flex-start' },
  },
  (align) => [
    actionsBase,
    {
      '@layer': {
        [componentLayer]: align,
      },
    },
  ],
);

export const retryError = style([
  textBase,
  {
    '@layer': {
      [componentLayer]: {
        color: vars.color.text.secondary,
        ...typo(caption.caption1.regular),
      },
    },
  },
]);
