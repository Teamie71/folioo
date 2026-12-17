'use client';

import { type MouseEvent, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  Navbar,
  type NavbarAccountState,
  type NavbarNavItem,
} from '@/components/bud/Navigation/Navbar';

type ServiceLinkSpec = {
  label: string;
  href: string;
  activePath: string;
};

const SERVICE_LINKS: ServiceLinkSpec[] = [
  {
    label: '직무 찾기',
    href: '/recommendation',
    activePath: '/recommendation',
  },
  {
    label: '경험 정리',
    href: '/experience/workspace',
    activePath: '/experience',
  },
  { label: '포트폴리오 첨삭', href: '/correction', activePath: '/correction' },
];

function isPathActive(pathname: string, activePath: string) {
  return pathname === activePath || pathname.startsWith(`${activePath}/`);
}

function NavbarFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`overflow-x-auto border ${radius.md} ${color.bg.default} ${color.border.divider}`}
    >
      <div className='mx-auto max-w-[66rem] min-w-[54rem] px-[1.5rem]'>
        {children}
      </div>
    </div>
  );
}

export function NavbarExamples() {
  const [activePath, setActivePath] = useState('/recommendation');
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [transitionState, setTransitionState] =
    useState<NavbarAccountState>('restoring');

  const preventAnd =
    (href: string, label: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      setActivePath(href);
      setLastAction(`이동: ${label} (${href})`);
    };

  const navItems: NavbarNavItem[] = SERVICE_LINKS.map((item) => ({
    label: item.label,
    href: item.href,
    current: isPathActive(activePath, item.activePath),
    onClick: preventAnd(item.href, item.label),
  }));

  const accountMenuItems = [
    {
      value: 'profile',
      label: '프로필',
      onSelect: () => setLastAction('계정 메뉴 → 프로필 모달 열기'),
    },
    {
      value: 'logout',
      label: '로그아웃',
      onSelect: () => setLastAction('계정 메뉴 → 로그아웃 확인 모달 열기'),
    },
  ];

  const commonBarProps = {
    items: navItems,
    onBrandClick: preventAnd('/', 'Folioo 홈'),
    feedbackHref: '/feedback',
    feedbackCurrent: isPathActive(activePath, '/feedback'),
    onFeedbackClick: preventAnd('/feedback', '피드백'),
  };

  return (
    <div className='flex flex-col gap-[2rem]'>
      <p
        aria-live='polite'
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        현재 활성 경로: <code className={color.text.default}>{activePath}</code>
        {lastAction ? ` · 마지막 동작: ${lastAction}` : ''}
      </p>

      {/* 1. PC 홈 · 비로그인 */}
      <section
        aria-label='PC 홈 · 비로그인'
        className='flex flex-col gap-[0.5rem]'
      >
        <h4 className={text.body.body2.semibold}>
          PC 홈 · 비로그인 (accountState=&quot;signedOut&quot;)
        </h4>
        <NavbarFrame>
          <Navbar
            {...commonBarProps}
            accountState='signedOut'
            onLoginClick={() => setLastAction('로그인 화면 이동 (/login)')}
          />
        </NavbarFrame>
      </section>

      {/* 2. PC 홈 · 로그인 (MY 메뉴) */}
      <section
        aria-label='PC 홈 · 로그인'
        className='flex flex-col gap-[0.5rem]'
      >
        <h4 className={text.body.body2.semibold}>
          PC 홈 · 로그인 · MY 메뉴 (accountState=&quot;signedIn&quot;)
        </h4>
        <NavbarFrame>
          <Navbar
            {...commonBarProps}
            accountState='signedIn'
            accountMenuItems={accountMenuItems}
          />
        </NavbarFrame>
      </section>

      {/* 3. 세션 복원 중 · 상태 전환 시 레이아웃 시프트 확인 */}
      <section
        aria-label='세션 복원 중'
        className='flex flex-col gap-[0.75rem]'
      >
        <div className='flex flex-wrap items-center justify-between gap-[0.5rem]'>
          <h4 className={text.body.body2.semibold}>
            세션 복원 중 · 상태 전환 확인 (accountState=&quot;restoring&quot;)
          </h4>
          <div className='flex flex-wrap gap-[0.5rem]'>
            {(
              [
                ['restoring', '세션 복원 중'],
                ['signedOut', '비로그인'],
                ['signedIn', '로그인'],
              ] as const
            ).map(([state, label]) => (
              <ActionButton
                key={state}
                size='s'
                variant={
                  transitionState === state ? 'brandOutline' : 'neutralOutline'
                }
                onClick={() => setTransitionState(state)}
              >
                {label}
              </ActionButton>
            ))}
          </div>
        </div>
        <NavbarFrame>
          {transitionState === 'signedIn' ? (
            <Navbar
              {...commonBarProps}
              accountState='signedIn'
              accountMenuItems={accountMenuItems}
            />
          ) : transitionState === 'signedOut' ? (
            <Navbar
              {...commonBarProps}
              accountState='signedOut'
              onLoginClick={() => setLastAction('로그인 화면 이동 (/login)')}
            />
          ) : (
            <Navbar {...commonBarProps} accountState='restoring' />
          )}
        </NavbarFrame>
      </section>

      {/* 4. 피드백 링크 숨김 */}
      <section
        aria-label='피드백 링크 숨김'
        className='flex flex-col gap-[0.5rem]'
      >
        <h4 className={text.body.body2.semibold}>
          피드백 링크 숨김 (showFeedback=false)
        </h4>
        <NavbarFrame>
          <Navbar
            {...commonBarProps}
            showFeedback={false}
            accountState='signedIn'
            accountMenuItems={accountMenuItems}
          />
        </NavbarFrame>
      </section>
    </div>
  );
}
