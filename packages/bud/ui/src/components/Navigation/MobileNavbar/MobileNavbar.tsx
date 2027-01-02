import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  type IconProps,
  LogoutIcon,
  MainLogoIcon,
  MenuIcon,
} from '@bud-design/icons';
import * as Dialog from '@radix-ui/react-dialog';
import {
  type AnchorHTMLAttributes,
  type ComponentType,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type MouseEventHandler,
  type ReactNode,
  type Ref,
  useCallback,
  useRef,
  useState,
} from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { NavigationItem } from '../NavigationItem/NavigationItem';
import * as styles from './MobileNavbar.css';

export type MobileNavbarHeader = 'home' | 'page' | 'profile';
export type MobileNavbarAccountState = 'signedOut' | 'signedIn' | 'restoring';

export type MobileNavbarNavItem =
  | {
      label: string;
      href: string;
      leadingIcon: ComponentType<IconProps>;
      /** 상위 메뉴가 현재 경로를 판정한 결과를 전달한다. */
      current?: boolean;
      onClick?: AnchorHTMLAttributes<HTMLAnchorElement>['onClick'];
      target?: string;
      rel?: string;
      showTrailingIcon?: boolean;
      availability?: 'available';
      statusLabel?: never;
    }
  | {
      label: string;
      leadingIcon: ComponentType<IconProps>;
      availability: 'unavailable';
      statusLabel?: string;
      href?: never;
      current?: never;
      onClick?: never;
      target?: never;
      rel?: never;
      showTrailingIcon?: never;
    };

type MobileNavbarCommonProps = {
  /** 모바일 상단바 유형 @default 'home' */
  header?: MobileNavbarHeader;
  /** `page` · `profile` 상단바의 현재 화면명. 본문에 제목을 두는 정책 페이지는 생략한다. */
  pageTitle?: string;
  /** 상단바 하단 구분선 표시 여부. 기본값은 `page`일 때 true, `home`·`profile`일 때 false. */
  showDivider?: boolean;
  /** 주 서비스 메뉴 목록 */
  items: readonly MobileNavbarNavItem[];
  /** 구분선 아래에 표시할 보조 메뉴 목록 (예: 피드백) */
  secondaryItems?: readonly MobileNavbarNavItem[];
  /** 제어 모드 메뉴 패널 열림 상태 */
  open?: boolean;
  /** 비제어 모드 초기 메뉴 패널 열림 상태 @default false */
  defaultOpen?: boolean;
  /** 메뉴 패널 열림 상태가 바뀔 때 호출한다. */
  onOpenChange?: (open: boolean) => void;
  /** 메뉴 링크·브랜드·계정 클릭 시 패널을 자동으로 닫을지 여부 @default true */
  closeOnNavigate?: boolean;
  /** 열린 메뉴 패널 너비 @default '18.125rem' */
  panelWidth?: string;
  /** 브랜드 로고 클릭 시 이동 경로 @default '/' */
  brandHref?: string;
  /** 브랜드 로고 링크의 접근 가능한 이름 @default 'Folioo 홈으로 이동' */
  brandLabel?: string;
  onBrandClick?: MouseEventHandler<HTMLAnchorElement>;
  /** `page` · `profile` 뒤로가기 버튼 클릭 핸들러 */
  onBackClick?: MouseEventHandler<HTMLButtonElement>;
  /** 뒤로가기 버튼 접근 가능한 이름 @default '뒤로 가기' */
  backLabel?: string;
  /** 햄버거 메뉴 열기 버튼 접근 가능한 이름 @default '메뉴 열기' */
  menuOpenLabel?: string;
  /** 메뉴 패널 닫기 버튼 접근 가능한 이름 @default '메뉴 닫기' */
  menuCloseLabel?: string;
  /** 상단바 `<nav>` 랜드마크 이름 @default '모바일 내비게이션' */
  navLabel?: string;
  /** 메뉴 패널 다이얼로그의 접근 가능한 제목 @default '모바일 메뉴' */
  panelTitle?: string;
  /** 패널 내부 `<nav>` 랜드마크 이름 @default '주요 메뉴' */
  navigationLabel?: string;
  /** 내부 이동 링크를 그릴 컴포넌트 (예: `next/link`). 생략하면 `<a>`로 렌더링한다. @default 'a' */
  linkComponent?: LinkComponent;
  ref?: Ref<HTMLElement>;
};

type MobileNavbarAccountProps =
  | {
      /** 비로그인 상태 · 로그인 진입만 표시 @default 'signedOut' */
      accountState?: 'signedOut';
      /** @default '로그인' */
      loginLabel?: string;
      /** @default 'Folioo와 커리어 기록을 시작하세요.' */
      loginDescription?: string;
      loginHref?: string;
      onLoginClick?: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
      userName?: never;
      userEmail?: never;
      profileSuffix?: never;
      socialIcon?: never;
      profileHref?: never;
      onProfileClick?: never;
      logoutLabel?: never;
      onLogoutClick?: never;
    }
  | {
      /** 로그인 상태 · 사용자 프로필 진입과 하단 로그아웃 버튼 표시 */
      accountState: 'signedIn';
      userName: string;
      userEmail?: string;
      /** 이름 뒤에 붙는 문구 @default '님 프로필' */
      profileSuffix?: string;
      /** 이메일 앞 20px 소셜 배지 아이콘. 생략하면 기본 원형 플레이스홀더를 표시한다. */
      socialIcon?: ReactNode;
      profileHref?: string;
      onProfileClick?: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
      /** @default '로그아웃' */
      logoutLabel?: string;
      onLogoutClick?: MouseEventHandler<HTMLButtonElement>;
      loginLabel?: never;
      loginDescription?: never;
      loginHref?: never;
      onLoginClick?: never;
    }
  | {
      /** 세션 복원 중 · 계정 영역과 로그아웃을 숨겨 상태 깜빡임을 방지한다. */
      accountState: 'restoring';
      loginLabel?: never;
      loginDescription?: never;
      loginHref?: never;
      onLoginClick?: never;
      userName?: never;
      userEmail?: never;
      profileSuffix?: never;
      socialIcon?: never;
      profileHref?: never;
      onProfileClick?: never;
      logoutLabel?: never;
      onLogoutClick?: never;
    };

type OwnKeys =
  | keyof MobileNavbarCommonProps
  | 'accountState'
  | 'loginLabel'
  | 'loginDescription'
  | 'loginHref'
  | 'onLoginClick'
  | 'userName'
  | 'userEmail'
  | 'profileSuffix'
  | 'socialIcon'
  | 'profileHref'
  | 'onProfileClick'
  | 'logoutLabel'
  | 'onLogoutClick'
  | 'children';

export type MobileNavbarProps = MobileNavbarCommonProps &
  MobileNavbarAccountProps &
  Omit<HTMLAttributes<HTMLElement>, OwnKeys>;

/**
 * 모바일 상단바와 오른쪽 햄버거 메뉴 패널을 한 조합으로 제공한다.
 * 상단바에서 현재 화면을 식별하고, 메뉴 패널에서 서비스와 계정으로 이동한다.
 */
export function MobileNavbar(props: MobileNavbarProps) {
  const {
    header = 'home',
    pageTitle,
    showDivider: showDividerProp,
    items,
    secondaryItems,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    closeOnNavigate = true,
    panelWidth,
    brandHref = '/',
    brandLabel = 'Folioo 홈으로 이동',
    onBrandClick,
    onBackClick,
    backLabel = '뒤로 가기',
    menuOpenLabel = '메뉴 열기',
    menuCloseLabel = '메뉴 닫기',
    navLabel = '모바일 내비게이션',
    panelTitle = '모바일 메뉴',
    navigationLabel = '주요 메뉴',
    linkComponent: LinkElement = 'a',
    accountState = 'signedOut',
    className,
    style,
    ref,
    ...rest
  } = props;

  const {
    loginLabel: _loginLabel,
    loginDescription: _loginDescription,
    loginHref: _loginHref,
    onLoginClick: _onLoginClick,
    userName: _userName,
    userEmail: _userEmail,
    profileSuffix: _profileSuffix,
    socialIcon: _socialIcon,
    profileHref: _profileHref,
    onProfileClick: _onProfileClick,
    logoutLabel: _logoutLabel,
    onLogoutClick: _onLogoutClick,
    ...navRest
  } = rest as Record<string, unknown>;
  void _loginLabel;
  void _loginDescription;
  void _loginHref;
  void _onLoginClick;
  void _userName;
  void _userEmail;
  void _profileSuffix;
  void _socialIcon;
  void _profileHref;
  void _onProfileClick;
  void _logoutLabel;
  void _onLogoutClick;

  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = openProp !== undefined;
  const isOpen = isControlled ? openProp : internalOpen;

  // 링크 이동이나 로그아웃 모달 열기로 닫힐 때는 햄버거 버튼으로 포커스를 되돌리지 않는다.
  const skipRestoreFocusRef = useRef(false);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) skipRestoreFocusRef.current = false;
      if (!isControlled) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const closeForTransition = useCallback(() => {
    skipRestoreFocusRef.current = true;
    handleOpenChange(false);
  }, [handleOpenChange]);

  const showDivider = showDividerProp ?? header === 'page';
  const hasSecondary = Boolean(secondaryItems && secondaryItems.length > 0);
  const panelStyle: CSSProperties | undefined = panelWidth
    ? ({ '--bud-mobile-navbar-panel-width': panelWidth } as CSSProperties)
    : undefined;

  const renderMenuItem = (item: MobileNavbarNavItem) => {
    if (item.availability === 'unavailable') {
      return (
        <NavigationItem
          key={item.label}
          availability="unavailable"
          label={item.label}
          leadingIcon={item.leadingIcon}
          statusLabel={item.statusLabel}
        />
      );
    }

    return (
      <NavigationItem
        key={item.href}
        layout="row"
        label={item.label}
        href={item.href}
        linkComponent={LinkElement}
        leadingIcon={item.leadingIcon}
        current={item.current}
        onClick={(event) => {
          item.onClick?.(event);
          if (closeOnNavigate) closeForTransition();
        }}
        target={item.target}
        rel={item.rel}
        showTrailingIcon={item.showTrailingIcon}
      />
    );
  };

  const renderAccountArea = () => {
    if (accountState === 'restoring') return null;

    if (accountState === 'signedIn' && props.accountState === 'signedIn') {
      const profileSuffix = props.profileSuffix ?? '님 프로필';
      const innerContent = (
        <>
          <span className={styles.accountHeadingRow}>
            <span className={styles.accountName}>{props.userName}</span>
            <span className={styles.accountSuffix}>{profileSuffix}</span>
            <span className={styles.accountChevron} aria-hidden="true">
              <ChevronRightIcon color="default" width={20} height={20} focusable={false} />
            </span>
          </span>
          {props.userEmail && (
            <span className={styles.accountMetaRow}>
              <span className={styles.socialBadgeSlot} aria-hidden="true">
                {props.socialIcon ?? <span className={styles.socialBadgeFallback} />}
              </span>
              <span className={styles.accountSubtext}>{props.userEmail}</span>
            </span>
          )}
        </>
      );

      return (
        <div className={styles.accountArea}>
          {props.profileHref ? (
            <LinkElement
              href={props.profileHref}
              aria-label={`${props.userName} ${profileSuffix}`}
              onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                (props.onProfileClick as MouseEventHandler<HTMLAnchorElement> | undefined)?.(event);
                if (closeOnNavigate) closeForTransition();
              }}
              {...pressEvents({})}
              className={styles.accountTrigger}
            >
              {innerContent}
            </LinkElement>
          ) : (
            <button
              type="button"
              aria-label={`${props.userName} ${profileSuffix}`}
              onClick={(event: MouseEvent<HTMLButtonElement>) => {
                (props.onProfileClick as MouseEventHandler<HTMLButtonElement> | undefined)?.(event);
                if (closeOnNavigate) closeForTransition();
              }}
              {...pressEvents({})}
              className={styles.accountTrigger}
            >
              {innerContent}
            </button>
          )}
        </div>
      );
    }

    const signedOutProps = props.accountState === 'signedOut' || !props.accountState ? props : null;
    const loginLabel = signedOutProps?.loginLabel ?? '로그인';
    const loginDescription =
      signedOutProps?.loginDescription ?? 'Folioo와 커리어 기록을 시작하세요.';
    const loginHref = signedOutProps?.loginHref;
    const onLoginClick = signedOutProps?.onLoginClick;

    const innerContent = (
      <>
        <span className={styles.accountHeadingRow}>
          <span className={styles.accountName}>{loginLabel}</span>
          <span className={styles.accountChevron} aria-hidden="true">
            <ChevronRightIcon color="default" width={20} height={20} focusable={false} />
          </span>
        </span>
        <span className={styles.accountSubtext}>{loginDescription}</span>
      </>
    );

    return (
      <div className={styles.accountArea}>
        {loginHref ? (
          <LinkElement
            href={loginHref}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => {
              (onLoginClick as MouseEventHandler<HTMLAnchorElement> | undefined)?.(event);
              if (closeOnNavigate) closeForTransition();
            }}
            {...pressEvents({})}
            className={styles.accountTrigger}
          >
            {innerContent}
          </LinkElement>
        ) : (
          <button
            type="button"
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              (onLoginClick as MouseEventHandler<HTMLButtonElement> | undefined)?.(event);
              if (closeOnNavigate) closeForTransition();
            }}
            {...pressEvents({})}
            className={styles.accountTrigger}
          >
            {innerContent}
          </button>
        )}
      </div>
    );
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={handleOpenChange}>
      <nav
        {...(navRest as HTMLAttributes<HTMLElement>)}
        ref={ref}
        aria-label={navLabel}
        style={style}
        className={cx(styles.topBar, showDivider && styles.topBarDivider, className)}
      >
        <div className={styles.topBarLeft}>
          {header === 'home' ? (
            <LinkElement
              href={brandHref}
              onClick={onBrandClick}
              aria-label={brandLabel}
              {...pressEvents({})}
              className={styles.homeBrandLink}
            >
              <MainLogoIcon
                color="primary"
                className={styles.homeLogo}
                aria-hidden="true"
                focusable={false}
              />
            </LinkElement>
          ) : (
            <>
              <button
                type="button"
                onClick={onBackClick}
                aria-label={backLabel}
                {...pressEvents({})}
                className={styles.iconActionButton}
              >
                <ChevronLeftIcon color="strong" aria-hidden="true" focusable={false} />
              </button>
              {pageTitle && <span className={styles.pageTitle}>{pageTitle}</span>}
            </>
          )}
        </div>

        <Dialog.Trigger asChild>
          <button
            type="button"
            aria-label={menuOpenLabel}
            {...pressEvents({})}
            className={styles.iconActionButton}
          >
            <MenuIcon color="strong" aria-hidden="true" focusable={false} />
          </button>
        </Dialog.Trigger>
      </nav>

      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          aria-describedby={undefined}
          style={panelStyle}
          className={styles.panel}
          onCloseAutoFocus={(event) => {
            if (skipRestoreFocusRef.current) {
              skipRestoreFocusRef.current = false;
              event.preventDefault();
            }
          }}
        >
          <Dialog.Title className={styles.srOnly}>{panelTitle}</Dialog.Title>

          <div className={styles.panelHeader}>
            <LinkElement
              href={brandHref}
              onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                onBrandClick?.(event);
                if (closeOnNavigate) closeForTransition();
              }}
              aria-label={brandLabel}
              {...pressEvents({})}
              className={styles.panelBrandLink}
            >
              <MainLogoIcon
                color="primary"
                className={styles.panelLogo}
                aria-hidden="true"
                focusable={false}
              />
            </LinkElement>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={menuCloseLabel}
                {...pressEvents({})}
                className={styles.panelCloseButton}
              >
                <CloseIcon color="strong" aria-hidden="true" focusable={false} />
              </button>
            </Dialog.Close>
          </div>

          <nav aria-label={navigationLabel} className={styles.menu}>
            <div className={styles.menuGroup}>{items.map(renderMenuItem)}</div>
            {hasSecondary && (
              <>
                <hr className={styles.divider} />
                <div className={styles.menuGroup}>{secondaryItems?.map(renderMenuItem)}</div>
              </>
            )}
            <hr className={styles.divider} />
          </nav>

          {renderAccountArea()}

          {accountState === 'signedIn' && props.accountState === 'signedIn' && (
            <div className={styles.logoutArea}>
              <button
                type="button"
                onClick={(event) => {
                  closeForTransition();
                  props.onLogoutClick?.(event);
                }}
                {...pressEvents({})}
                className={styles.logoutButton}
              >
                <span className={styles.logoutContent}>
                  <LogoutIcon
                    color="default"
                    width={24}
                    height={24}
                    aria-hidden="true"
                    focusable={false}
                  />
                  <span>{props.logoutLabel ?? '로그아웃'}</span>
                </span>
              </button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
