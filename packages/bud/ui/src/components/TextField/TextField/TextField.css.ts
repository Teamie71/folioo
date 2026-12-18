import { text, vars } from '@bud-design/tokens';
import { style } from '@vanilla-extract/css';

import { componentLayer } from '../../../layers.css';

const border = `1px solid ${vars.color.border.placeholder}`;

export { error, label, required } from '../InputField/InputField.css';

export const field = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gap: vars.spacing.md,
      minInlineSize: 0,
      selectors: {
        '&[data-invalid]': {
          gap: vars.spacing.xs,
        },
      },
    },
  },
});

export const header = style({
  '@layer': {
    [componentLayer]: {
      display: 'grid',
      gap: vars.spacing['2xs'],
    },
  },
});

export const description = style([
  text.caption.caption1.regular,
  {
    '@layer': {
      [componentLayer]: {
        margin: 0,
        color: vars.color.text.secondary,
        overflowWrap: 'anywhere',
      },
    },
  },
]);

const control = style({
  '@layer': {
    [componentLayer]: {
      display: 'block',
      boxSizing: 'border-box',
      inlineSize: '100%',
      minInlineSize: 0,
      margin: 0,
      color: vars.color.text.default,
    },
  },
});

const editable = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        '&::placeholder': {
          color: vars.color.text.placeholder,
          opacity: 1,
        },
      },
    },
  },
});

const embeddedFocus = style({
  '@layer': {
    [componentLayer]: {
      selectors: {
        '&:focus-visible': {
          outline: `0.125rem solid ${vars.color.border.focus}`,
          borderRadius: vars.radius.xs,
        },
      },
    },
  },
});

const box = style([
  control,
  text.textfield,
  {
    '@layer': {
      [componentLayer]: {
        minBlockSize: '10.625rem',
        paddingInline: vars.spacing.xl,
        paddingBlock: vars.spacing.lg,
        border,
        borderRadius: vars.radius['2xl'],
        backgroundColor: vars.color.bg.default,
        overflowWrap: 'anywhere',
      },
    },
  },
]);

const autoResize = style({
  '@layer': {
    [componentLayer]: {
      resize: 'vertical',
      overflowWrap: 'anywhere',
      '@supports': {
        '(field-sizing: content)': {
          fieldSizing: 'content',
          resize: 'none',
        },
      },
    },
  },
});

export const textarea = style([
  box,
  editable,
  autoResize,
  {
    '@layer': {
      [componentLayer]: {
        selectors: {
          '&:focus': {
            outline: 'none',
            boxShadow: `inset 0 0 0 1px ${vars.color.border.focus}`,
          },
        },
        '@media': {
          '(forced-colors: active)': {
            selectors: {
              '&:focus': { outline: '1px solid Highlight', outlineOffset: -1 },
            },
          },
        },
      },
    },
  },
]);

export const embeddedInput = style([
  control,
  text.caption.caption1.regular,
  editable,
  embeddedFocus,
  autoResize,
  {
    '@layer': {
      [componentLayer]: {
        padding: vars.spacing.none,
        border: 0,
        backgroundColor: 'transparent',
      },
    },
  },
]);

export const value = style([
  box,
  {
    '@layer': {
      [componentLayer]: {
        whiteSpace: 'pre-wrap',
      },
    },
  },
]);

export const line = style([
  control,
  text.textfield,
  editable,
  {
    '@layer': {
      [componentLayer]: {
        padding: vars.spacing.none,
        paddingBlockEnd: vars.spacing['2xs'],
        border: 0,
        borderBlockEnd: border,
        borderRadius: vars.radius.none,
        backgroundColor: 'transparent',
        selectors: {
          '&:focus': {
            outline: 'none',
            borderBlockEndColor: vars.color.border.primary,
            boxShadow: `inset 0 -0.5px 0 ${vars.color.border.primary}`,
          },
        },
        '@media': {
          '(forced-colors: active)': {
            selectors: {
              '&:focus': { borderBlockEndColor: 'Highlight' },
            },
          },
        },
      },
    },
  },
]);
