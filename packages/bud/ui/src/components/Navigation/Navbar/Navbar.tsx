import { MainLogoIcon, ProfileIcon } from '@bud-design/icons';
import type { AnchorHTMLAttributes, HTMLAttributes, MouseEventHandler, Ref } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { ActionMenu, type ActionMenuItem } from '../../Select/ActionMenu/ActionMenu';
import { NavigationItem } from '../NavigationItem/NavigationItem';
import * as styles from './Navbar.css';

export type NavbarNavItem = {
  label: string;
  href: string;
  /** 상위 메뉴가 현재 경로를 판정한 결과를 전달한다. */
  current?: boolean;
  onClick?: AnchorHTMLAttributes<HTMLAnchorElement>['onClick'];
  target?: string;
  rel?: string;
};

export type NavbarAccountState = 'signedOut' | 'signedIn' | 'restoring';

type NavbarCommonProps = {
  /** 왼쪽에 가로형 `NavigationItem`으로 배치할 주요 서비스 링크 목록 */
  items: readonly NavbarNavItem[];
  /** 브랜드 로고 클릭 시 이동 경로 @default '/' */
  brandHref?: string;
  /** 브랜드 로고 링크의 접근 가능한 이름 @default 'Folioo 홈으로 이동' */
  brandLabel?: string;
  onBrandClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 주요 서비스 링크 `<nav>`의 접근 가능한 이름 @default '주요 메뉴' */
  navigationLabel?: string;
  /** 오른쪽에 피드백 링크를 표시한다 (`feedbackHref`와 함께 전달 시 노출). @default true */
  showFeedback?: boolean;
  /** @default '피드백' */
  feedbackLabel?: string;
  /** 피드백 링크 이동 경로 (사용 화면에서 연결) */
  feedbackHref?: string;
  feedbackCurrent?: boolean;
  onFeedbackClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 내부 이동 링크를 그릴 컴포넌트 (예: `next/link`). 생략하면 `<a>`로 렌더링한다. @default 'a' */
  linkComponent?: LinkComponent;
  ref?: Ref<HTMLElement>;
};

type NavbarAccountProps =
  | {
      /** 비로그인 상태 · 로그인 버튼 표시 @default 'signedOut' */
      accountState?: 'signedOut';
      /** @default '로그인' */
      loginLabel?: string;
      /** 지정하면 `<a>` 링크로 렌더링한다. 생략하면 `<button type="button">`으로 렌더링한다. */
      loginHref?: string;
      onLoginClick?: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
      accountLabel?: never;
      accountMenuLabel?: never;
      accountMenuItems?: never;
      accountMenuOpen?: never;
      defaultAccountMenuOpen?: never;
      onAccountMenuOpenChange?: never;
    }
  | {
      /** 로그인 상태 · MY 버튼과 `ActionMenu`(프로필 · 로그아웃) 표시 */
      accountState: 'signedIn';
      /** MY 메뉴 항목 (예: 프로필 · 로그아웃) */
      accountMenuItems: readonly ActionMenuItem[];
      /** @default 'MY' */
      accountLabel?: string;
      /** @default 'MY 메뉴' */
      accountMenuLabel?: string;
      accountMenuOpen?: boolean;
      defaultAccountMenuOpen?: boolean;
      onAccountMenuOpenChange?: (open: boolean) => void;
      loginLabel?: never;
      loginHref?: never;
      onLoginClick?: never;
    }
  | {
      /** 세션 복원 중 · 로그인 버튼 크기만큼 투명 자리를 확보해 레이아웃 시프트를 방지한다. */
      accountState: 'restoring';
      /** 투명 자리 크기 계산에 쓸 기준 라벨 @default '로그인' */
      loginLabel?: string;
      loginHref?: never;
      onLoginClick?: never;
      accountLabel?: never;
      accountMenuLabel?: never;
      accountMenuItems?: never;
      accountMenuOpen?: never;
      defaultAccountMenuOpen?: never;
      onAccountMenuOpenChange?: never;
    };

type OwnKeys =
  | keyof NavbarCommonProps
  | 'accountState'
  | 'loginLabel'
  | 'loginHref'
  | 'onLoginClick'
  | 'accountLabel'
  | 'accountMenuLabel'
  | 'accountMenuItems'
  | 'accountMenuOpen'
  | 'defaultAccountMenuOpen'
  | 'onAccountMenuOpenChange'
  | 'children';

export type NavbarProps = NavbarCommonProps &
  NavbarAccountProps &
  Omit<HTMLAttributes<HTMLElement>, OwnKeys>;

/**
 * PC 홈 상단의 전역 이동 영역이다.
 * 홈 로고와 서비스 링크를 왼쪽에, 피드백과 계정 진입을 오른쪽에 배치한다.
 * 고정 헤더 위치와 배너 오프셋, 홈 콘텐츠 최대 너비는 상위 앱 셸에서 관리한다.
 */
export function Navbar(props: NavbarProps) {
  const {
    items,
    brandHref = '/',
    brandLabel = 'Folioo 홈으로 이동',
    onBrandClick,
    navigationLabel = '주요 메뉴',
    showFeedback = true,
    feedbackLabel = '피드백',
    feedbackHref,
    feedbackCurrent,
    onFeedbackClick,
    linkComponent: LinkElement = 'a',
    accountState = 'signedOut',
    className,
    ref,
    ...rest
  } = props;

  // 분기 전용 props는 DOM <header>에 내려가지 않도록 제거한다.
  const {
    loginLabel: _loginLabel,
    loginHref: _loginHref,
    onLoginClick: _onLoginClick,
    accountLabel: _accountLabel,
    accountMenuLabel: _accountMenuLabel,
    accountMenuItems: _accountMenuItems,
    accountMenuOpen: _accountMenuOpen,
    defaultAccountMenuOpen: _defaultAccountMenuOpen,
    onAccountMenuOpenChange: _onAccountMenuOpenChange,
    ...headerRest
  } = rest as Record<string, unknown>;
  void _loginLabel;
  void _loginHref;
  void _onLoginClick;
  void _accountLabel;
  void _accountMenuLabel;
  void _accountMenuItems;
  void _accountMenuOpen;
  void _defaultAccountMenuOpen;
  void _onAccountMenuOpenChange;

  const renderAccountEntry = () => {
    if (accountState === 'restoring') {
      const reserveLabel =
        props.accountState === 'restoring' ? (props.loginLabel ?? '로그인') : '로그인';
      return (
        <span className={cx(styles.loginButton, styles.restoringPlaceholder)} aria-hidden="true">
          {reserveLabel}
        </span>
      );
    }

    if (accountState === 'signedIn' && props.accountState === 'signedIn') {
      const accountLabel = props.accountLabel ?? 'MY';
      const accountMenuLabel = props.accountMenuLabel ?? 'MY 메뉴';

      return (
        <ActionMenu
          density="regular"
          align="end"
          items={props.accountMenuItems}
          open={props.accountMenuOpen}
          defaultOpen={props.defaultAccountMenuOpen}
          onOpenChange={props.onAccountMenuOpenChange}
          aria-label={accountMenuLabel}
          trigger={(triggerProps) => {
            const isOpen = triggerProps['aria-expanded'];
            return (
              <button
                {...triggerProps}
                {...pressEvents({})}
                type="button"
                className={styles.accountButton}
              >
                <span className={styles.accountIcon} aria-hidden="true">
                  <ProfileIcon color={isOpen ? 'selected' : 'strong'} focusable={false} />
                </span>
                <span className={styles.accountLabelGroup}>
                  <span className={styles.accountLabelReserve} aria-hidden="true">
                    {accountLabel}
                  </span>
                  <span className={styles.accountLabel}>{accountLabel}</span>
                </span>
              </button>
            );
          }}
        />
      );
    }

    const signedOutProps = props.accountState === 'signedOut' || !props.accountState ? props : null;
    const loginLabel = signedOutProps?.loginLabel ?? '로그인';
    const loginHref = signedOutProps?.loginHref;
    const onLoginClick = signedOutProps?.onLoginClick;

    if (loginHref) {
      return (
        <LinkElement
          href={loginHref}
          onClick={onLoginClick as MouseEventHandler<HTMLAnchorElement> | undefined}
          {...pressEvents({})}
          className={styles.loginButton}
        >
          {loginLabel}
        </LinkElement>
      );
    }

    return (
      <button
        type="button"
        onClick={onLoginClick as MouseEventHandler<HTMLButtonElement> | undefined}
        {...pressEvents({})}
        className={styles.loginButton}
      >
        {loginLabel}
      </button>
    );
  };

  return (
    <header
      {...(headerRest as HTMLAttributes<HTMLElement>)}
      ref={ref}
      className={cx(styles.root, className)}
    >
      <div className={styles.bar}>
        <div className={styles.leftGroup}>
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

          <nav aria-label={navigationLabel} className={styles.primaryNav}>
            {items.map((item) => (
              <NavigationItem
                key={item.href}
                linkComponent={LinkElement}
                layout="horizontal"
                label={item.label}
                href={item.href}
                current={item.current}
                onClick={item.onClick}
                target={item.target}
                rel={item.rel}
              />
            ))}
          </nav>
        </div>

        <div className={styles.utilityArea}>
          {showFeedback && feedbackHref && (
            <NavigationItem
              linkComponent={LinkElement}
              layout="horizontal"
              label={feedbackLabel}
              href={feedbackHref}
              current={feedbackCurrent}
              onClick={onFeedbackClick}
            />
          )}
          {renderAccountEntry()}
        </div>
      </div>
    </header>
  );
}
