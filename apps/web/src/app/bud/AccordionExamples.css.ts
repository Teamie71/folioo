import { vars } from '@bud-design/tokens';
import { globalStyle, style } from '@vanilla-extract/css';

const wideFaq = '(min-width: 40rem)';
const faqReferenceWidth = '(min-width: 66rem)';

export const landingFaq = style({});
export const faqNumberIcon = style({
  inlineSize: '100%',
  aspectRatio: '1 / 1',
});

// Figma 11556:6759에서 닫힌 첫 PC 카드만 안쪽 그림자가 20%다.
globalStyle(`${landingFaq} > :first-child:not([data-open])::after`, {
  '@container': {
    [wideFaq]: { boxShadow: 'inset 0 2px 4px 0 rgb(0 0 0 / 20%)' },
  },
});

// PC 시안의 수동 줄바꿈은 카드 폭 1056px에서 적용한다.
export const faqDesktopBreak = style({
  display: 'none',
  '@container': { [faqReferenceWidth]: { display: 'inline' } },
});

export const faqMobileBreak = style({
  '@container': { [wideFaq]: { display: 'none' } },
});

export const faqMobileEmphasis = style({
  '@container': {
    [wideFaq]: { fontWeight: vars.typography.body.body1.medium.weight },
  },
});

// Figma의 빈 한 줄은 현재 본문 행간만큼 띄운다.
export const faqParagraph = style({ marginBlockStart: '1lh' });
