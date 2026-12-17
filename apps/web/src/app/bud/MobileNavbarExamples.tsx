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
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import {
  MobileNavbar,
  type MobileNavbarAccountState,
  type MobileNavbarHeader,
  type MobileNavbarNavItem,
} from '@/components/bud/Navigation/MobileNavbar';

function isPathActive(pathname: string, activePath: string) {
  return pathname === activePath || pathname.startsWith(`${activePath}/`);
}

type HeaderPreset = {
  id: string;
  title: string;
  caption: string;
  header: MobileNavbarHeader;
  pageTitle?: string;
  showDivider?: boolean;
  bodyText: string;
};

const HEADER_PRESETS: readonly HeaderPreset[] = [
  {
    id: 'home',
    title: '모바일 홈 (Header = Home)',
    caption: '홈 로고(24px)와 햄버거 메뉴 열기 버튼 표시',
    header: 'home',
    bodyText: '홈 콘텐츠 영역',
  },
  {
    id: 'page',
    title: '모바일 서비스 화면 (Header = Page)',
    caption: '뒤로가기 + 화면 제목(body1.semibold) + 하단 구분선',
    header: 'page',
    pageTitle: '직무 찾기',
    showDivider: true,
    bodyText: '서비스 콘텐츠 영역',
  },
  {
    id: 'page-no-divider',
    title: '모바일 경험 목록 (Page · 구분선 생략)',
    caption: 'showDivider={false} 조합',
    header: 'page',
    pageTitle: '경험 정리',
    showDivider: false,
    bodyText: '상단 구분선 없는 경험 목록 영역',
  },
  {
    id: 'profile',
    title: '모바일 프로필 (Header = Profile)',
    caption: '프로필 제목 · 뒤로가기 · 구분선 및 OBT 배너 생략',
    header: 'profile',
    pageTitle: '프로필',
    bodyText: '프로필 설정 영역',
  },
  {
    id: 'policy',
    title: '독립 정책 페이지 (Page · 제목 생략)',
    caption: 'pageTitle 생략 · 문서 제목은 본문에 배치',
    header: 'page',
    showDivider: true,
    bodyText: '서비스 이용약관 (본문 제목)',
  },
];

export function MobileNavbarExamples() {
  const [activePath, setActivePath] = useState('/recommendation');
  const [accountState, setAccountState] =
    useState<MobileNavbarAccountState>('signedIn');
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const handleNav =
    (href: string, label: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      setActivePath(href);
      setLastAction(`이동: ${label} (${href})`);
    };

  const mainItems: MobileNavbarNavItem[] = [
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

  const secondaryItems: MobileNavbarNavItem[] = [
    {
      label: '피드백',
      href: '/feedback',
      leadingIcon: FeedbackIcon,
      current: isPathActive(activePath, '/feedback'),
      onClick: handleNav('/feedback', '피드백'),
    },
  ];

  const renderNavbar = (preset: HeaderPreset) => {
    const commonProps = {
      header: preset.header,
      pageTitle: preset.pageTitle,
      showDivider: preset.showDivider,
      items: mainItems,
      secondaryItems,
      onBrandClick: handleNav('/', 'Folioo 홈'),
      onBackClick: () => setLastAction(`뒤로 가기 (${preset.title})`),
    };

    if (accountState === 'signedIn') {
      return (
        <MobileNavbar
          {...commonProps}
          accountState='signedIn'
          userName='김수진'
          userEmail='abcfolioo@gmail.com'
          profileHref='/profile'
          onProfileClick={(event) => {
            event.preventDefault();
            setActivePath('/profile');
            setLastAction('프로필 화면 이동 (/profile)');
          }}
          onLogoutClick={() => {
            setLastAction('패널 닫힘 → 로그아웃 ConfirmModal 열림');
            setLogoutModalOpen(true);
          }}
        />
      );
    }

    if (accountState === 'signedOut') {
      return (
        <MobileNavbar
          {...commonProps}
          accountState='signedOut'
          loginHref='/login'
          onLoginClick={(event) => {
            event.preventDefault();
            setLastAction('로그인 화면 이동 (/login)');
          }}
        />
      );
    }

    return <MobileNavbar {...commonProps} accountState='restoring' />;
  };

  return (
    <div className='flex flex-col gap-[1.5rem]'>
      <div className='flex flex-wrap items-center justify-between gap-[0.75rem]'>
        <p
          aria-live='polite'
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          현재 활성 경로:{' '}
          <code className={color.text.default}>{activePath}</code>
          {lastAction ? ` · 마지막 동작: ${lastAction}` : ''}
        </p>

        <div className='flex flex-wrap items-center gap-[0.5rem]'>
          <span
            className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
          >
            패널 계정 상태:
          </span>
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

      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        각 360px 상단바의 햄버거 버튼을 눌러 오른쪽 메뉴 패널을 열 수 있습니다.
        일반 닫기(X · 딤 · Escape)는 햄버거 버튼으로 포커스를 되돌리고, 로그인
        상태에서 로그아웃을 누르면 패널이 닫힌 뒤 ConfirmModal로 초점이
        이동합니다.
      </p>

      <div className='grid grid-cols-1 gap-[1.5rem] md:grid-cols-2'>
        {HEADER_PRESETS.map((preset) => (
          <section
            key={preset.id}
            aria-label={preset.title}
            className='flex flex-col gap-[0.5rem]'
          >
            <div className='flex flex-col gap-[0.125rem]'>
              <h4 className={text.body.body2.semibold}>{preset.title}</h4>
              <p
                className={`${text.caption.caption1.regular} ${color.text.secondary}`}
              >
                {preset.caption}
              </p>
            </div>
            <div
              className={`w-full max-w-[22.5rem] overflow-hidden border ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
            >
              {renderNavbar(preset)}
              <div className='flex h-[4.5rem] items-center justify-center px-[1rem]'>
                <span
                  className={`${text.caption.caption1.regular} ${color.text.secondary}`}
                >
                  {preset.bodyText}
                </span>
              </div>
            </div>
          </section>
        ))}
      </div>

      <ConfirmModal
        open={logoutModalOpen}
        onOpenChange={setLogoutModalOpen}
        title='정말 로그아웃 하시겠습니까?'
        confirmLabel='로그아웃'
        cancelLabel='취소'
        onConfirm={() => {
          setAccountState('signedOut');
          setLastAction('로그아웃 완료 (비로그인 상태 전환)');
        }}
        onCancel={() => setLastAction('로그아웃 취소')}
      />
    </div>
  );
}
