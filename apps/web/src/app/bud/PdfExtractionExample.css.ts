import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

export const pdfExtractionTabs = style({});

globalStyle(`${pdfExtractionTabs} [role="tab"][aria-selected="false"]`, {
  backgroundColor: vars.color.bg.default,
});
