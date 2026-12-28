import { vars } from '@bud-design/tokens';
import {
  createContainer,
  createVar,
  globalStyle,
  style,
  styleVariants,
  type StyleRule,
} from '@vanilla-extract/css';
import { componentLayer } from '../../../layers.css';

const { spacing, color, radius, typography } = vars;
const { body1, body2 } = typography.body;
const { h4, h5 } = typography.header;
const { caption1, caption2 } = typography.caption;
const container = createContainer('accordion');
const wide = `${container} (min-width: 40rem)`;
const motionMedia = '(prefers-reduced-motion: no-preference)';
const hoverMedia = '(hover: hover)';
const duration = '200ms';
const motion = `${duration} ease-in-out`;
const compactChevron = `calc(${spacing.xl} + ${spacing['2xs']})`;
const faqPadding = createVar();

const layer = (rule: StyleRule) => ({ '@layer': { [componentLayer]: rule } });
const font = (token: typeof body2.regular) => ({
  fontSize: token.size,
  fontWeight: token.weight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});

export const appearance = styleVariants({
  plain: {},
  faq: layer({ gap: spacing.sm }),
  resultCard: layer({ gap: spacing.sm }),
});

export const plainLayout = styleVariants({
  default: {},
  terms: {},
  activity: layer({ gap: spacing.xs }),
  inline: {},
});

export const root = style(
  layer({
    display: 'flex',
    flexDirection: 'column',
    minInlineSize: 0,
    containerType: 'inline-size',
    containerName: container,
    fontFamily: `${typography.font.default}, sans-serif`,
    color: color.text.default,
  }),
);

export const item = style(
  layer({
    minInlineSize: 0,
    selectors: {
      [`${plainLayout.terms} > &:not(:last-child)`]: { marginBlockEnd: spacing.xl },
      [`${appearance.plain}:not(${plainLayout.activity}, ${plainLayout.terms}, ${plainLayout.inline}) > &`]:
        {
          borderRadius: radius.none,
          borderBlockEnd: `1px solid ${color.border.divider}`,
        },
      [`${appearance.faq} > &`]: {
        position: 'relative',
        isolation: 'isolate',
        borderRadius: radius.lg,
        backgroundColor: color.bg.default,
        // Figma 15088:4645 · 15088:4652. FAQ 전용 4% 외부 그림자.
        boxShadow: '0 4px 8px 0 rgb(0 0 0 / 4%)',
        vars: { [faqPadding]: spacing.lg },
      },
      [`${appearance.resultCard} > &`]: {
        borderRadius: radius.lg,
        backgroundColor: color.bg.default,
        boxShadow: `0 2px 8px 0 ${vars.shadowColor.default}`,
      },
    },
    '@container': {
      [wide]: {
        selectors: {
          [`${plainLayout.terms} > &:not(:last-child)`]: { marginBlockEnd: spacing.lg },
          [`${appearance.faq} > &`]: {
            borderRadius: radius['2xl'],
            vars: { [faqPadding]: compactChevron },
          },
        },
      },
    },
  }),
);

// 제품 Figma 11556:6760 · 10910:19101. 그라데이션 레이어 전체가 30%다.
const faqItem = `${appearance.faq} > ${item}`;
globalStyle(
  `${faqItem}::before, ${faqItem}::after`,
  layer({
    content: '""',
    position: 'absolute',
    inset: 0,
    zIndex: -1,
    borderRadius: 'inherit',
    pointerEvents: 'none',
  }),
);
globalStyle(
  `${faqItem}::before`,
  layer({
    backgroundImage: 'linear-gradient(to right, #CCDDFF, #F6F8FF)',
    opacity: 0.3,
    '@media': { [motionMedia]: { transition: `opacity ${motion}` } },
  }),
);
// 흰색과 그라데이션 양쪽에서 안쪽 그림자가 보이도록 배경 위에 그린다.
globalStyle(`${faqItem}::after`, layer({ boxShadow: 'inset 0 2px 4px 0 rgb(0 0 0 / 4%)' }));
globalStyle(`${faqItem}[data-open]::before`, layer({ opacity: 0 }));
globalStyle(`${faqItem}:hover::before`, layer({ '@media': { [hoverMedia]: { opacity: 0 } } }));
globalStyle(
  `${faqItem} + ${item}`,
  layer({ '@container': { [wide]: { marginBlockStart: spacing.xs } } }),
);

export const header = style(
  layer({
    display: 'flex',
    alignItems: 'center',
    minInlineSize: 0,
    selectors: {
      [`${plainLayout.terms} > ${item} > &`]: {
        gap: spacing['2xs'],
        paddingInlineStart: spacing.md,
      },
      [`${plainLayout.terms} > ${item}:first-child > &`]: { paddingInlineStart: spacing.xs },
      [`${plainLayout.activity} &`]: {
        borderRadius: radius.md,
        backgroundColor: color.bg.hover,
      },
      [`${appearance.resultCard} &`]: { borderRadius: radius.lg },
      [`${appearance.resultCard} ${item}[data-open] &`]: {
        borderEndStartRadius: radius.none,
        borderEndEndRadius: radius.none,
      },
    },
    '@media': {
      [hoverMedia]: {
        selectors: {
          [`${appearance.plain}:not(${plainLayout.activity}, ${plainLayout.terms}, ${plainLayout.inline}) &:hover`]:
            {
              backgroundColor: color.bg.hover,
            },
        },
      },
    },
    '@container': {
      [wide]: {
        selectors: {
          [`${plainLayout.terms} > ${item} > &, ${plainLayout.terms} > ${item}:first-child > &`]: {
            gap: spacing.xs,
            paddingInlineStart: spacing.lg,
          },
        },
      },
    },
  }),
);

export const heading = style(layer({ flex: 1, minInlineSize: 0, margin: 0 }));
export const termsHeading = style(layer({ flex: 'none' }));
export const headerAction = style(
  layer({ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }),
);

export const trigger = style(
  layer({
    ...font(h5),
    display: 'flex',
    alignItems: 'center',
    gap: spacing.xs,
    inlineSize: '100%',
    minInlineSize: 0,
    padding: `${spacing.md} 0`,
    border: 0,
    borderRadius: 'inherit',
    background: 'transparent',
    color: 'inherit',
    fontFamily: 'inherit',
    textAlign: 'start',
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
    selectors: {
      '&:focus-visible': {
        outline: `1.5px solid ${color.border.focus}`,
        outlineOffset: `calc(-1 * ${spacing['3xs']})`,
      },
      '&:disabled': { color: color.text.unactive, cursor: 'not-allowed' },
      [`${plainLayout.terms} &`]: { inlineSize: 'fit-content', maxInlineSize: '100%' },
      [`${plainLayout.activity} &`]: {
        ...font(body2.regular),
        padding: `${spacing.xs} ${spacing.sm}`,
        gap: spacing['2xs'],
      },
      [`${plainLayout.activity} &[aria-expanded="true"]`]: font(body2.semibold),
      [`${plainLayout.inline} &`]: {
        ...font(caption1.regular),
        inlineSize: 'fit-content',
        maxInlineSize: '100%',
        padding: 0,
        gap: spacing.xs,
        color: color.text.secondary,
      },
      [`${plainLayout.inline} &:disabled`]: { color: color.text.unactive },
      [`${plainLayout.inline} &:focus-visible`]: { outlineOffset: spacing['3xs'] },
      [`${appearance.faq} &`]: {
        ...font(body2.bold),
        alignItems: 'flex-start',
        gap: spacing['3xs'],
        padding: faqPadding,
      },
      [`${appearance.resultCard} &`]: {
        ...font(body2.regular),
        padding: spacing.sm,
        gap: spacing.sm,
      },
    },
    '@media': {
      [hoverMedia]: {
        selectors: {
          [`${plainLayout.inline} &:hover:not(:disabled)`]: {
            color: color.text.default,
          },
        },
      },
    },
    '@container': {
      [wide]: {
        selectors: {
          [`${plainLayout.terms} &`]: font(h4),
          [`${appearance.faq} &`]: {
            ...font(h4),
            alignItems: 'center',
            gap: spacing.md,
            paddingInline: spacing['3xl'],
          },
        },
      },
    },
  }),
);
export const termsTrigger = style(layer({ padding: 0 }));

export const label = style(
  layer({
    flex: 1,
    minInlineSize: 0,
    overflowWrap: 'anywhere',
    display: 'flex',
    flexDirection: 'column',
    selectors: {
      [`${plainLayout.terms} &`]: {
        ...font(h5),
        display: 'block',
        flex: '0 1 auto',
        color: '#000000',
      },
      [`${plainLayout.activity} &`]: {
        display: 'block',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
      [`${plainLayout.inline} &`]: { flex: '0 1 auto' },
      [`${appearance.resultCard} &`]: { gap: spacing['3xs'] },
    },
    '@container': {
      [wide]: { selectors: { [`${plainLayout.terms} &`]: font(h4) } },
    },
  }),
);

export const metadata = style(
  layer({
    ...font(caption2),
    selectors: {
      [`${plainLayout.terms} &`]: {
        ...font(body2.bold),
        marginInlineStart: spacing['2xs'],
        color: color.text.secondary,
      },
    },
    '@container': {
      [wide]: { selectors: { [`${plainLayout.terms} &`]: font(h5) } },
    },
  }),
);

export const leading = style(
  layer({
    display: 'inline-grid',
    placeItems: 'center',
    flex: 'none',
    selectors: {
      [`${appearance.faq} &`]: {
        inlineSize: `calc(${spacing.md} + ${spacing['3xs']})`,
        blockSize: `calc(${spacing.xl} + ${spacing['3xs']})`,
        marginInlineEnd: `calc(${spacing.xs} - ${spacing['3xs']})`,
      },
    },
    '@container': {
      [wide]: {
        selectors: {
          [`${appearance.faq} &`]: {
            inlineSize: compactChevron,
            blockSize: compactChevron,
            marginInlineEnd: 0,
          },
        },
      },
    },
  }),
);

export const chevron = style(
  layer({
    display: 'block',
    flexShrink: 0,
    inlineSize: spacing.xl,
    blockSize: spacing.xl,
    color: color.icon.strong,
    selectors: {
      [`${trigger}[aria-expanded="true"] > &`]: { transform: 'rotate(180deg)' },
      [`${plainLayout.activity} &`]: {
        inlineSize: spacing.md,
        blockSize: spacing.md,
        color: color.icon.default,
        transform: 'rotate(-90deg)',
      },
      [`${plainLayout.activity} ${trigger}[aria-expanded="true"] > &`]: {
        transform: 'rotate(0deg)',
      },
      [`${plainLayout.inline} &`]: {
        inlineSize: spacing.md,
        blockSize: spacing.md,
        color: color.icon.default,
        transform: 'rotate(0deg)',
      },
      [`${plainLayout.inline} ${trigger}[aria-expanded="true"] > &`]: {
        transform: 'rotate(90deg)',
      },
      [`${appearance.faq} &`]: { color: color.icon.default },
      [`${appearance.resultCard} &`]: {
        inlineSize: compactChevron,
        blockSize: compactChevron,
      },
      [`${trigger}:disabled > &`]: { color: 'inherit' },
    },
    '@media': {
      [motionMedia]: { transition: `transform ${motion}` },
      [hoverMedia]: {
        selectors: {
          [`${plainLayout.inline} ${trigger}:hover:not(:disabled) > &`]: {
            color: color.icon.defaultHover,
          },
        },
      },
    },
    '@container': {
      [wide]: {
        selectors: {
          [`${appearance.faq} &`]: { inlineSize: spacing['3xl'], blockSize: spacing['3xl'] },
        },
      },
    },
  }),
);
globalStyle(
  `${appearance.resultCard} ${chevron} path`,
  layer({ vectorEffect: 'non-scaling-stroke' }),
);

export const panel = style(
  layer({
    display: 'grid',
    gridTemplateRows: '0fr',
    visibility: 'hidden',
    selectors: { [`${item}[data-open] > &`]: { gridTemplateRows: '1fr', visibility: 'visible' } },
    '@media': {
      [motionMedia]: {
        // 본문을 접는 동안 보이게 두고, inert는 닫히는 순간부터 포커스와 조작을 막는다.
        transition: `grid-template-rows ${motion}, visibility 0s ${duration}`,
        selectors: { [`${item}[data-open] > &`]: { transitionDelay: '0s' } },
      },
    },
  }),
);

export const clip = style(layer({ minBlockSize: 0, overflow: 'hidden' }));
export const content = style(
  layer({
    ...font(body1.regular),
    overflowWrap: 'anywhere',
    paddingBlockEnd: spacing.md,
    selectors: {
      [`${plainLayout.terms} &`]: { paddingBlockStart: spacing.lg },
      [`${plainLayout.activity} &`]: {
        ...font(body2.regular),
        // Figma 15082:3706의 16/160% 본문은 시안에서 줄당 26px로 배치된다.
        lineHeight: '1.625',
        marginBlockStart: spacing.xs,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: color.bg.default,
        boxShadow: `inset 0 0 0 1px ${color.border.placeholder}`,
      },
      [`${plainLayout.inline} &`]: {
        ...font(caption1.regular),
        color: color.text.default,
        paddingBlockStart: spacing.xs,
        paddingBlockEnd: 0,
      },
      [`${appearance.faq} &`]: {
        ...font(caption1.regular),
        padding: `0 ${faqPadding} ${faqPadding}`,
      },
      [`${appearance.resultCard} &`]: {
        ...font(caption1.regular),
        padding: `${spacing.sm} ${spacing.sm} ${spacing.lg}`,
      },
    },
    '@container': {
      [wide]: {
        selectors: {
          [`${plainLayout.terms} &`]: { paddingInline: spacing.md, paddingBlockEnd: spacing.lg },
          [`${appearance.faq} &`]: {
            ...font(body1.medium),
            // 제품 Figma 11556:6913의 20/150% 조합은 별도 타이포 토큰이 없다.
            fontSize: h4.size,
            lineHeight: 1.5,
            paddingInline: spacing['3xl'],
          },
        },
      },
    },
  }),
);
