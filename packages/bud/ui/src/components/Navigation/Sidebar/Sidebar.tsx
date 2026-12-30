import {
  ChevronRightIcon,
  type IconProps,
  LogoutIcon,
  MainLogoIcon,
  MainLogoSymbolIcon,
  SidebarPanelIcon,
} from '@bud-design/icons';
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
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { Tooltip } from '../../Alert/Tooltip/Tooltip';
import { IconButton } from '../../Button/IconButton/IconButton';
import { NavigationItem } from '../NavigationItem/NavigationItem';
import { buildSidebarExpandCursor } from './Interaction/SidebarExpandCursor';
import {
  collapsedMoving,
  expandedFolded,
  expandedMoving,
  foldingSymbol,
  symbolUnfolded,
} from './Interaction/SidebarMotion.css';
import * as styles from './Sidebar.css';

export type SidebarAccountState = 'signedOut' | 'signedIn' | 'restoring';

export type SidebarNavItem =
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

type SidebarCommonProps = {
  /** 주 서비스 메뉴 목록 (펼침 · 접힘에서 동일한 항목과 순서를 공유한다) */
  items: readonly SidebarNavItem[];
  /** 구분선 아래에 표시할 보조 메뉴 목록 (예: 피드백) */
  secondaryItems?: readonly SidebarNavItem[];
  /** 제어 모드 펼침 상태 */
  expanded?: boolean;
  /** 비제어 모드 초기 펼침 상태 @default false */
  defaultExpanded?: boolean;
  /** 펼침 상태가 바뀔 때 호출한다. */
  onExpandedChange?: (expanded: boolean) => void;
  /** 펼침 상태일 때 사이드바 바깥 클릭으로 자동 접기 @default true */
  closeOnOutsideClick?: boolean;
  /** 펼친 패널 너비 (앱 셸에서 지정). @default '15rem' */
  expandedWidth?: string;
  /** 브랜드 로고 클릭 시 이동 경로 @default '/' */
  brandHref?: string;
  /** 브랜드 로고 링크의 접근 가능한 이름 @default 'Folioo 홈으로 이동' */
  brandLabel?: string;
  onBrandClick?: MouseEventHandler<HTMLAnchorElement>;
  /** `<aside>` 랜드마크 이름 @default '사이드바' */
  sidebarLabel?: string;
  /** `<nav>` 랜드마크 이름 @default '주요 메뉴' */
  navigationLabel?: string;
  /** 접힘 상태에서 펼치기 버튼 툴팁 및 접근 가능한 이름 @default '사이드바 열기' */
  expandLabel?: string;
  /** 펼침 상태에서 접기 버튼 접근 가능한 이름 @default '사이드바 접기' */
  collapseLabel?: string;
  /** 내부 이동 링크를 그릴 컴포넌트 (예: `next/link`). 생략하면 `<a>`로 렌더링한다. @default 'a' */
  linkComponent?: LinkComponent;
  ref?: Ref<HTMLElement>;
};

type SidebarAccountProps =
  | {
      /** 비로그인 상태 · 로그인 진입 표시 @default 'signedOut' */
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
      onProfileClick?: MouseEventHandler<HTMLButtonElement>;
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
      onProfileClick?: never;
      logoutLabel?: never;
      onLogoutClick?: never;
    };

type OwnKeys =
  | keyof SidebarCommonProps
  | 'accountState'
  | 'loginLabel'
  | 'loginDescription'
  | 'loginHref'
  | 'onLoginClick'
  | 'userName'
  | 'userEmail'
  | 'profileSuffix'
  | 'socialIcon'
  | 'onProfileClick'
  | 'logoutLabel'
  | 'onLogoutClick'
  | 'children';

export type SidebarProps = SidebarCommonProps &
  SidebarAccountProps &
  Omit<HTMLAttributes<HTMLElement>, OwnKeys>;

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return;
  if (typeof ref === 'function') ref(value);
  else (ref as { current: T | null }).current = value;
}

/**
 * PC 작업 화면의 전역 사이드바이다.
 * 펼침과 접힘에서 동일한 링크·순서·현재 위치를 공유하며, 접힘이 기본 상태이다.
 */
export function Sidebar(props: SidebarProps) {
  const {
    items,
    secondaryItems,
    expanded: expandedProp,
    defaultExpanded = false,
    onExpandedChange,
    closeOnOutsideClick = true,
    expandedWidth,
    brandHref = '/',
    brandLabel = 'Folioo 홈으로 이동',
    onBrandClick,
    sidebarLabel = '사이드바',
    navigationLabel = '주요 메뉴',
    expandLabel = '사이드바 열기',
    collapseLabel = '사이드바 접기',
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
    onProfileClick: _onProfileClick,
    logoutLabel: _logoutLabel,
    onLogoutClick: _onLogoutClick,
    ...asideRest
  } = rest as Record<string, unknown>;
  void _loginLabel;
  void _loginDescription;
  void _loginHref;
  void _onLoginClick;
  void _userName;
  void _userEmail;
  void _profileSuffix;
  void _socialIcon;
  void _onProfileClick;
  void _logoutLabel;
  void _onLogoutClick;

  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isControlled = expandedProp !== undefined;
  const isExpanded = isControlled ? expandedProp : internalExpanded;

  // 폭이 바뀌는 동안 펼친 내용과 접힌 내용을 겹쳐 두고, 아이콘 하나가 이어서 움직이게 한다.
  // 'before'는 출발하는 모습을 한 번 그리는 단계로, 이 모습에서 전환을 시작한다.
  const [motion, setMotion] = useState<'idle' | 'before' | 'moving'>('idle');
  const [previousExpanded, setPreviousExpanded] = useState(isExpanded);
  if (previousExpanded !== isExpanded) {
    setPreviousExpanded(isExpanded);
    // 도중에 방향이 바뀌면 두 내용이 모두 있으므로 보이던 모습에서 그대로 이어진다.
    if (motion === 'idle') setMotion('before');
  }
  const isMoving = motion !== 'idle';
  const looksExpanded = motion === 'before' ? !isExpanded : isExpanded;

  const asideRef = useRef<HTMLElement | null>(null);
  const expandButtonRef = useRef<HTMLButtonElement | null>(null);
  const collapseButtonRef = useRef<HTMLButtonElement | null>(null);
  const pendingFocusToggleRef = useRef(false);

  const updateExpanded = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalExpanded(next);
      onExpandedChange?.(next);
    },
    [isControlled, onExpandedChange],
  );

  useLayoutEffect(() => {
    if (motion !== 'before') return;
    // 출발하는 모습을 브라우저가 계산하게 해야 다음 렌더링에서 전환이 시작된다.
    asideRef.current?.getBoundingClientRect();
    setMotion('moving');
  }, [motion]);

  // 내용은 폭과 같은 시간으로 움직이므로 폭 전환이 끝나면 보이지 않는 쪽을 없앤다. 모션 줄이기처럼 전환이 없으면 바로 없앤다.
  useEffect(() => {
    if (motion !== 'moving') return;

    let isCurrent = true;
    const transitions = asideRef.current?.getAnimations() ?? [];
    void Promise.allSettled(transitions.map((transition) => transition.finished)).then(() => {
      if (isCurrent) setMotion('idle');
    });

    return () => {
      isCurrent = false;
    };
  }, [isExpanded, motion]);

  // 토글 버튼 교체 시 새 토글 버튼으로 포커스를 옮긴다.
  useEffect(() => {
    if (!pendingFocusToggleRef.current) return;
    pendingFocusToggleRef.current = false;
    const target = isExpanded ? collapseButtonRef.current : expandButtonRef.current;
    // 폭이 좁을 때 초점을 옮기면 내용이 옆으로 스크롤되므로 막는다.
    target?.focus({ preventScroll: true });
  }, [isExpanded]);

  const syncExpandCursor = useCallback((aside: HTMLElement | null) => {
    if (!aside) return;

    const cursor = buildSidebarExpandCursor(aside);
    if (cursor) {
      if (aside.style.getPropertyValue('--bud-sidebar-expand-cursor') !== cursor) {
        aside.style.setProperty('--bud-sidebar-expand-cursor', cursor);
      }
    } else {
      aside.style.removeProperty('--bud-sidebar-expand-cursor');
    }
  }, []);

  // 접힌 상태에서 현재 토큰 색상으로 커스텀 펼침 커서를 생성해 주입한다.
  useEffect(() => {
    if (isExpanded) return;
    syncExpandCursor(asideRef.current);
  }, [isExpanded, syncExpandCursor]);

  // 펼친 상태에서 바깥을 클릭하면 외부 클릭 대상의 동작을 유지하면서 사이드바를 접는다.
  useEffect(() => {
    if (!isExpanded || !closeOnOutsideClick) return;

    const handleOutsideClick = (event: globalThis.MouseEvent) => {
      const aside = asideRef.current;
      if (aside && event.target instanceof Node && !aside.contains(event.target)) {
        updateExpanded(false);
      }
    };

    document.addEventListener('click', handleOutsideClick, true);
    return () => document.removeEventListener('click', handleOutsideClick, true);
  }, [isExpanded, closeOnOutsideClick, updateExpanded]);

  const handleToggleFromButton = (next: boolean) => {
    pendingFocusToggleRef.current = true;
    updateExpanded(next);
  };

  const handleCollapsedBackgroundClick = (event: MouseEvent<HTMLElement>) => {
    if (isExpanded) return;
    const target = event.target as HTMLElement | null;
    if (!target || target.closest('a, button, [role="tooltip"], [data-sidebar-no-expand]')) return;
    updateExpanded(true);
  };

  const renderExpandedItem = (item: SidebarNavItem) => {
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
        onClick={item.onClick}
        target={item.target}
        rel={item.rel}
        showTrailingIcon={item.showTrailingIcon}
      />
    );
  };

  const renderCollapsedItem = (item: SidebarNavItem) => {
    if (item.availability === 'unavailable') {
      const Icon = item.leadingIcon;
      const statusText = item.statusLabel ?? '준비중';
      return (
        <Tooltip
          key={item.label}
          label={`${item.label} (${statusText})`}
          align="start"
          interactive={false}
          trigger={(triggerProps) => (
            <span
              {...triggerProps}
              role="img"
              aria-label={`${item.label} ${statusText}`}
              data-sidebar-no-expand=""
              className={styles.unavailableCollapsedItem}
            >
              <Icon color="default" width={24} height={24} aria-hidden focusable={false} />
            </span>
          )}
        />
      );
    }

    return (
      <NavigationItem
        key={item.href}
        layout="icon"
        label={item.label}
        href={item.href}
        linkComponent={LinkElement}
        leadingIcon={item.leadingIcon}
        iconSize={24}
        current={item.current}
        onClick={item.onClick}
        target={item.target}
        rel={item.rel}
      />
    );
  };

  const renderAccountArea = () => {
    if (accountState === 'restoring') return null;

    if (accountState === 'signedIn' && props.accountState === 'signedIn') {
      const profileSuffix = props.profileSuffix ?? '님 프로필';
      return (
        <div className={styles.accountArea}>
          <button
            type="button"
            onClick={props.onProfileClick}
            {...pressEvents({})}
            aria-label={`${props.userName} ${profileSuffix}`}
            className={styles.accountTrigger}
          >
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
          </button>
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
            onClick={onLoginClick as MouseEventHandler<HTMLAnchorElement> | undefined}
            {...pressEvents({})}
            className={styles.accountTrigger}
          >
            {innerContent}
          </LinkElement>
        ) : (
          <button
            type="button"
            onClick={onLoginClick as MouseEventHandler<HTMLButtonElement> | undefined}
            {...pressEvents({})}
            className={styles.accountTrigger}
          >
            {innerContent}
          </button>
        )}
      </div>
    );
  };

  const hasSecondary = Boolean(secondaryItems && secondaryItems.length > 0);
  const inlineStyle: CSSProperties | undefined = expandedWidth
    ? ({ '--bud-sidebar-expanded-width': expandedWidth, ...style } as CSSProperties)
    : style;

  return (
    <aside
      {...(asideRest as HTMLAttributes<HTMLElement>)}
      ref={(node) => {
        asideRef.current = node;
        assignRef(ref, node);
      }}
      aria-label={sidebarLabel}
      onPointerEnter={(event) => {
        if (!isExpanded) syncExpandCursor(asideRef.current);
        const onPointerEnter = (asideRest as HTMLAttributes<HTMLElement>).onPointerEnter;
        onPointerEnter?.(event);
      }}
      onClick={(event) => {
        handleCollapsedBackgroundClick(event);
        const onClick = (asideRest as HTMLAttributes<HTMLElement>).onClick;
        onClick?.(event);
      }}
      style={inlineStyle}
      className={cx(styles.root, isExpanded ? styles.expanded : styles.collapsed, className)}
    >
      <div className={styles.scrollArea}>
        {(isExpanded || isMoving) && (
          <div
            className={cx(
              styles.expandedInner,
              isMoving && expandedMoving,
              isMoving && !looksExpanded && expandedFolded,
            )}
            inert={!isExpanded}
          >
            <div className={styles.brandAreaExpanded}>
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
              <span className={styles.collapseTriggerReveal}>
                <IconButton
                  ref={collapseButtonRef}
                  size="m"
                  surface="transparent"
                  aria-label={collapseLabel}
                  aria-expanded={true}
                  onClick={() => handleToggleFromButton(false)}
                  className={styles.collapseTrigger}
                  icon={<SidebarPanelIcon focusable={false} />}
                />
              </span>
            </div>

            <nav aria-label={navigationLabel} className={styles.menuExpanded}>
              <div className={styles.menuGroupExpanded}>{items.map(renderExpandedItem)}</div>
              {hasSecondary && (
                <>
                  <hr className={styles.dividerExpanded} />
                  <div className={styles.menuGroupExpanded}>
                    {secondaryItems?.map(renderExpandedItem)}
                  </div>
                </>
              )}
              <hr className={styles.dividerExpanded} />
            </nav>

            {renderAccountArea()}

            {accountState === 'signedIn' && props.accountState === 'signedIn' && (
              <div className={styles.logoutArea}>
                <button
                  type="button"
                  onClick={props.onLogoutClick}
                  {...pressEvents({})}
                  className={styles.logoutButton}
                >
                  <span className={styles.logoutContent}>
                    <LogoutIcon
                      color="default"
                      width={24}
                      height={24}
                      aria-hidden
                      focusable={false}
                    />
                    <span>{props.logoutLabel ?? '로그아웃'}</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
        {(!isExpanded || isMoving) && (
          <div
            className={cx(
              styles.collapsedInner,
              isMoving && collapsedMoving,
              isMoving && looksExpanded && symbolUnfolded,
            )}
            inert={isExpanded}
          >
            <div className={styles.brandAreaCollapsed}>
              <Tooltip
                label={expandLabel}
                placement="bottom"
                align="start"
                disabled={isExpanded}
                interactive={false}
                trigger={({ 'aria-describedby': _desc, ...triggerProps }) => (
                  <button
                    {...triggerProps}
                    {...pressEvents(triggerProps)}
                    ref={(node) => {
                      expandButtonRef.current = node;
                      triggerProps.ref(node);
                    }}
                    type="button"
                    aria-label={expandLabel}
                    aria-expanded={false}
                    onClick={() => handleToggleFromButton(true)}
                    className={styles.expandTrigger}
                  >
                    <span className={styles.brandSymbolLayer} aria-hidden="true">
                      <MainLogoSymbolIcon
                        className={foldingSymbol}
                        color="primary"
                        width={26.3}
                        height={26.3}
                        focusable={false}
                      />
                    </span>
                    <span className={styles.brandToggleLayer} aria-hidden="true">
                      <SidebarPanelIcon focusable={false} />
                    </span>
                  </button>
                )}
              />
            </div>

            <nav aria-label={navigationLabel} className={styles.menuCollapsed}>
              <div className={styles.menuGroupCollapsed}>{items.map(renderCollapsedItem)}</div>
              {hasSecondary && (
                <>
                  <hr className={styles.dividerCollapsed} />
                  <div className={styles.menuGroupCollapsed}>
                    {secondaryItems?.map(renderCollapsedItem)}
                  </div>
                </>
              )}
              <hr className={styles.dividerCollapsed} />
            </nav>
          </div>
        )}
      </div>
    </aside>
  );
}
