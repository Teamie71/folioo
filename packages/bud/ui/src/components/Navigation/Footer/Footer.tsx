import { InstagramIcon, MainLogoIcon } from '@bud-design/icons';
import {
  type AnchorHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEventHandler,
  type ReactNode,
  type Ref,
} from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { ActionButton } from '../../Button/ActionButton/ActionButton';
import * as styles from './Footer.css';

export type FooterLayout = 'responsive' | 'desktop' | 'mobile';

export type FooterLinkItem = {
  label: string;
  href: string;
  onClick?: AnchorHTMLAttributes<HTMLAnchorElement>['onClick'];
  target?: string;
  rel?: string;
};

export type FooterPolicyLinkItem = FooterLinkItem & {
  /** 개인정보 처리방침처럼 강조가 필요한 약관 링크에 굵기를 적용한다. */
  emphasis?: boolean;
};

export type FooterCompanyInfoItem = {
  label: string;
  href?: string;
  target?: string;
  rel?: string;
  ariaLabel?: string;
};

type FooterOwnProps = {
  /** 배치 모드. 기본값은 화면 너비(768px)에 따라 자동 전환한다. @default 'responsive' */
  layout?: FooterLayout;
  /** 서비스 링크 그룹 제목 @default '서비스' */
  serviceLabel?: string;
  /** 서비스 `<nav>` 랜드마크 이름 @default '서비스 메뉴' */
  serviceNavLabel?: string;
  /** 서비스 화면으로 이동하는 링크 목록 */
  serviceLinks: readonly FooterLinkItem[];
  /** 피드백 CTA 노출 여부 (`feedbackHref`와 함께 전달 시 표시) @default true */
  showFeedback?: boolean;
  /** 피드백 CTA 라벨 @default '서비스 피드백 남기기' */
  feedbackLabel?: string;
  /** 피드백 CTA 이동 경로 (사용 화면에서 연결) */
  feedbackHref?: string;
  onFeedbackClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 브랜드 홈 로고 이동 경로 @default '/' */
  brandHref?: string;
  /** 브랜드 홈 로고 링크의 접근 가능한 이름 @default 'Folioo 홈으로 이동' */
  brandLabel?: string;
  onBrandClick?: MouseEventHandler<HTMLAnchorElement>;
  /** SNS 링크 노출 여부 (`socialHref`와 함께 전달 시 표시) @default true */
  showSocialLink?: boolean;
  /** SNS 이동 주소 (사용 화면에서 연결) */
  socialHref?: string;
  /** SNS 링크의 접근 가능한 이름 @default 'Folioo 인스타그램' */
  socialLabel?: string;
  /** 커스텀 SNS 아이콘. 생략하면 기본 InstagramIcon(20px, color="primary")을 표시한다. */
  socialIcon?: ReactNode;
  onSocialClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 회사 정보 행 목록 (PC 기본, `mobileCompanyInfoRows` 미지정 시 모바일 공용) */
  companyInfoRows: readonly (readonly FooterCompanyInfoItem[])[];
  /** 모바일 전용 회사 정보 행 구성이 다를 때 전달한다. */
  mobileCompanyInfoRows?: readonly (readonly FooterCompanyInfoItem[])[];
  /** 정책 `<nav>` 랜드마크 이름 @default '정책 링크' */
  policyNavLabel?: string;
  /** 정책·약관 링크 목록 */
  policyLinks: readonly FooterPolicyLinkItem[];
  /** 하단 저작권 문구 */
  copyright: string;
  /** 내부 콘텐츠 최대 너비 @default '66rem' */
  maxWidth?: string;
  /**
   * 내부 이동 링크를 그릴 컴포넌트 (예: `next/link`). 생략하면 `<a>`로 렌더링한다.
   * 외부로 나가는 SNS·회사 정보 링크는 항상 `<a>`로 렌더링한다.
   * @default 'a'
   */
  linkComponent?: LinkComponent;
  ref?: Ref<HTMLElement>;
};

export type FooterProps = FooterOwnProps &
  Omit<HTMLAttributes<HTMLElement>, keyof FooterOwnProps | 'children'>;

function renderCompanyRows(
  rows: readonly (readonly FooterCompanyInfoItem[])[],
  extraClassName?: string,
) {
  return (
    <div className={cx(styles.companyInfo, extraClassName)}>
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className={styles.companyRow}>
          {row.map((item) =>
            item.href ? (
              <a
                key={item.label}
                href={item.href}
                target={item.target}
                rel={item.rel}
                aria-label={item.ariaLabel}
                {...pressEvents({})}
                className={cx(styles.companyItem, styles.textLink)}
              >
                {item.label}
              </a>
            ) : (
              <p key={item.label} className={styles.companyItem}>
                {item.label}
              </p>
            ),
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * 랜딩과 독립 약관 페이지에서 서비스 이동, 정책 링크, 회사 정보를 제공하는 반응형 푸터이다.
 */
export function Footer({
  layout = 'responsive',
  serviceLabel = '서비스',
  serviceNavLabel = '서비스 메뉴',
  serviceLinks,
  showFeedback = true,
  feedbackLabel = '서비스 피드백 남기기',
  feedbackHref,
  onFeedbackClick,
  brandHref = '/',
  brandLabel = 'Folioo 홈으로 이동',
  onBrandClick,
  showSocialLink = true,
  socialHref,
  socialLabel = 'Folioo 인스타그램',
  socialIcon,
  onSocialClick,
  companyInfoRows,
  mobileCompanyInfoRows,
  policyNavLabel = '정책 링크',
  policyLinks,
  copyright,
  maxWidth,
  linkComponent: LinkElement = 'a',
  className,
  style,
  ref,
  ...rest
}: FooterProps) {
  const inlineStyle: CSSProperties | undefined = maxWidth
    ? ({ '--bud-footer-max-width': maxWidth, ...style } as CSSProperties)
    : style;

  const hasSeparateMobileRows = Boolean(mobileCompanyInfoRows && mobileCompanyInfoRows.length > 0);

  return (
    <footer
      {...rest}
      ref={ref}
      style={inlineStyle}
      className={cx(styles.root, styles.layout[layout], className)}
    >
      <div className={styles.inner}>
        <div className={styles.serviceArea}>
          <p className={styles.serviceTitle}>{serviceLabel}</p>

          <nav aria-label={serviceNavLabel} className={styles.serviceNav}>
            {serviceLinks.map((item) => (
              <LinkElement
                key={item.href}
                href={item.href}
                onClick={item.onClick}
                target={item.target}
                rel={item.rel}
                {...pressEvents({})}
                className={styles.textLink}
              >
                {item.label}
              </LinkElement>
            ))}
          </nav>

          {showFeedback && feedbackHref && (
            <div className={styles.feedbackSlot}>
              <ActionButton
                size="m"
                variant="neutralOutline"
                href={feedbackHref}
                linkComponent={LinkElement}
                onClick={onFeedbackClick}
              >
                {feedbackLabel}
              </ActionButton>
            </div>
          )}
        </div>

        <hr className={styles.divider} />

        <div className={styles.companyArea}>
          <div className={styles.brandRow}>
            <LinkElement
              href={brandHref}
              onClick={onBrandClick}
              aria-label={brandLabel}
              {...pressEvents({})}
              className={styles.brandLink}
            >
              <MainLogoIcon
                color="primary"
                className={styles.brandLogo}
                aria-hidden="true"
                focusable={false}
              />
            </LinkElement>

            {showSocialLink && socialHref && (
              <a
                href={socialHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={socialLabel}
                onClick={onSocialClick}
                {...pressEvents({})}
                className={styles.socialLink}
              >
                {socialIcon ?? (
                  <InstagramIcon
                    color="primary"
                    width={20}
                    height={20}
                    aria-hidden="true"
                    focusable={false}
                  />
                )}
              </a>
            )}
          </div>

          {hasSeparateMobileRows && layout === 'responsive' ? (
            <>
              {renderCompanyRows(companyInfoRows, styles.desktopOnly)}
              {renderCompanyRows(mobileCompanyInfoRows!, styles.mobileOnly)}
            </>
          ) : layout === 'mobile' && hasSeparateMobileRows ? (
            renderCompanyRows(mobileCompanyInfoRows!)
          ) : (
            renderCompanyRows(companyInfoRows)
          )}
        </div>

        <div className={styles.policyArea}>
          <nav aria-label={policyNavLabel} className={styles.policyNav}>
            <ul className={styles.policyList}>
              {policyLinks.map((item) => (
                <li key={item.href} className={styles.policyItem}>
                  <LinkElement
                    href={item.href}
                    onClick={item.onClick}
                    target={item.target}
                    rel={item.rel}
                    {...pressEvents({})}
                    className={cx(styles.textLink, item.emphasis && styles.policyLinkEmphasis)}
                  >
                    {item.label}
                  </LinkElement>
                </li>
              ))}
            </ul>
          </nav>
          <p className={styles.copyright}>{copyright}</p>
        </div>
      </div>
    </footer>
  );
}
