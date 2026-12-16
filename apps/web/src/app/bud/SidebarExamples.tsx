'use client';

import { type MouseEvent, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  CorrectionPortfolioIcon,
  ExperienceIcon,
  FeedbackIcon,
  JobSearchIcon,
} from '@/components/bud/Icons';
import {
  Sidebar,
  type SidebarAccountState,
  type SidebarNavItem,
} from '@/components/bud/Navigation/Sidebar';

function isPathActive(pathname: string, activePath: string) {
  return pathname === activePath || pathname.startsWith(`${activePath}/`);
}

export function SidebarExamples() {
  const [activePath, setActivePath] = useState('/experience/workspace');
  const [accountState, setAccountState] =
    useState<SidebarAccountState>('signedIn');
  const [outsideClickCount, setOutsideClickCount] = useState(0);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const handleNav =
    (href: string, label: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      setActivePath(href);
      setLastAction(`이동: ${label} (${href})`);
    };

  const mainItems: SidebarNavItem[] = [
    {
      label: '직무 찾기',
      href: '/recommendation',
      leadingIcon: JobSearchIcon,
      current: isPathActive(activePath, '/recommendation'),
      onClick: handleNav('/recommendation', '직무 찾기'),
    },
    {
      label: '경험 정리',
      href: '/experience/workspace',
      leadingIcon: ExperienceIcon,
      current: isPathActive(activePath, '/experience'),
      onClick: handleNav('/experience/workspace', '경험 정리'),
    },
    {
      label: '포트폴리오 첨삭',
      href: '/correction',
      leadingIcon: CorrectionPortfolioIcon,
      current: isPathActive(activePath, '/correction'),
      onClick: handleNav('/correction', '포트폴리오 첨삭'),
    },
  ];

  const secondaryItems: SidebarNavItem[] = [
    {
      label: '피드백',
      href: '/feedback',
      leadingIcon: FeedbackIcon,
      current: isPathActive(activePath, '/feedback'),
      onClick: handleNav('/feedback', '피드백'),
    },
  ];

  const commonProps = {
    items: mainItems,
    secondaryItems,
    onBrandClick: handleNav('/', 'Folioo 홈'),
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

      {/* 1. PC 작업 화면 기본(Collapsed) ↔ 펼침(Expanded) · 바깥 클릭 · 포커스 이동 */}
      <section
        aria-label='PC 작업 화면 인터랙티브 사이드바'
        className='flex flex-col gap-[0.75rem]'
      >
        <div className='flex flex-wrap items-center justify-between gap-[0.5rem]'>
          <h4 className={text.body.body2.semibold}>
            PC 작업 화면 (기본 접힘 · 로고 버튼/빈 영역 클릭으로 열기 · 바깥
            클릭으로 접기)
          </h4>
          <div className='flex flex-wrap gap-[0.5rem]'>
            {(
              [
                ['signedIn', '로그인'],
                ['signedOut', '비로그인'],
                ['restoring', '세션 복원 중'],
              ] as const
            ).map(([state, label]) => (
              <ActionButton
                key={state}
                size='s'
                variant={
                  accountState === state ? 'brandOutline' : 'neutralOutline'
                }
                onClick={() => setAccountState(state)}
              >
                {label}
              </ActionButton>
            ))}
          </div>
        </div>

        <div
          className={`flex h-[28rem] overflow-hidden border ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
        >
          {accountState === 'signedIn' ? (
            <Sidebar
              {...commonProps}
              accountState='signedIn'
              userName='김수진'
              userEmail='abcfolioo@gmail.com'
              onProfileClick={() => setLastAction('프로필 모달 열기')}
              onLogoutClick={() => setLastAction('로그아웃 확인 모달 열기')}
            />
          ) : accountState === 'signedOut' ? (
            <Sidebar
              {...commonProps}
              accountState='signedOut'
              onLoginClick={() => setLastAction('로그인 화면 이동 (/login)')}
            />
          ) : (
            <Sidebar {...commonProps} accountState='restoring' />
          )}

          <div className='flex min-w-0 flex-1 flex-col items-start justify-center gap-[0.75rem] p-[2rem]'>
            <p className={`${text.body.body2.semibold} ${color.text.default}`}>
              작업 영역 (바깥 클릭 동작 확인)
            </p>
            <p
              className={`${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              사이드바를 펼친 뒤 아래 버튼을 누르면, 사이드바가 접히면서 버튼
              동작도 그대로 실행됩니다.
            </p>
            <ActionButton
              size='s'
              variant='neutralOutline'
              onClick={() => {
                setOutsideClickCount((count) => count + 1);
                setLastAction(`작업 영역 버튼 클릭 (${outsideClickCount + 1})`);
              }}
            >
              바깥 버튼 클릭 ({outsideClickCount})
            </ActionButton>
          </div>
        </div>
      </section>

      {/* 2. 작업 화면의 계정 상태 비교 (펼침 고정) & 화면 높이가 부족한 경우 */}
      <section
        aria-label='작업 화면 계정 상태 및 짧은 높이 스크롤'
        className='flex flex-col gap-[0.75rem]'
      >
        <h4 className={text.body.body2.semibold}>
          펼침 상태 · 계정 조합 및 짧은 화면 스크롤
        </h4>
        <div className='flex flex-wrap items-start gap-[1.5rem]'>
          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              로그인 (Signed in)
            </span>
            <div
              className={`h-[26.5rem] overflow-hidden border ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
            >
              <Sidebar
                {...commonProps}
                expanded
                closeOnOutsideClick={false}
                accountState='signedIn'
                userName='김수진'
                userEmail='abcfolioo@gmail.com'
                onProfileClick={() => setLastAction('프로필 모달 열기')}
                onLogoutClick={() => setLastAction('로그아웃 확인 모달 열기')}
              />
            </div>
          </div>

          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              비로그인 (Signed out)
            </span>
            <div
              className={`h-[26.5rem] overflow-hidden border ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
            >
              <Sidebar
                {...commonProps}
                expanded
                closeOnOutsideClick={false}
                accountState='signedOut'
                onLoginClick={() => setLastAction('로그인 화면 이동 (/login)')}
              />
            </div>
          </div>

          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              화면 높이 부족 (320px · 내부 스크롤)
            </span>
            <div
              className={`h-[20rem] overflow-hidden border ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
            >
              <Sidebar
                {...commonProps}
                expanded
                closeOnOutsideClick={false}
                accountState='signedIn'
                userName='김수진'
                userEmail='abcfolioo@gmail.com'
                onProfileClick={() => setLastAction('프로필 모달 열기')}
                onLogoutClick={() => setLastAction('로그아웃 확인 모달 열기')}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
