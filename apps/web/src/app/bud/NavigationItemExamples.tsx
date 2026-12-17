'use client';

import { type ComponentType, type MouseEvent, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import {
  CloseIcon,
  CorrectionPortfolioIcon,
  ExperienceIcon,
  FeedbackIcon,
  type IconProps,
  JobSearchIcon,
  MainLogoIcon,
  MainLogoSymbolIcon,
  SidebarPanelIcon,
} from '@/components/bud/Icons';
import { NavigationItem } from '@/components/bud/Navigation/NavigationItem';

type ServiceNavItem = {
  label: string;
  href: string;
  activePath: string;
  icon: ComponentType<IconProps>;
  section: 'main' | 'secondary';
};

const SERVICE_NAV_ITEMS: ServiceNavItem[] = [
  {
    label: '직무 찾기',
    href: '/recommendation',
    activePath: '/recommendation',
    icon: JobSearchIcon,
    section: 'main',
  },
  {
    label: '경험 정리',
    href: '/experience/workspace',
    activePath: '/experience',
    icon: ExperienceIcon,
    section: 'main',
  },
  {
    label: '포트폴리오 첨삭',
    href: '/correction',
    activePath: '/correction',
    icon: CorrectionPortfolioIcon,
    section: 'main',
  },
  {
    label: '피드백',
    href: '/feedback',
    activePath: '/feedback',
    icon: FeedbackIcon,
    section: 'secondary',
  },
];

const mainItems = SERVICE_NAV_ITEMS.filter((item) => item.section === 'main');
const secondaryItems = SERVICE_NAV_ITEMS.filter(
  (item) => item.section === 'secondary',
);

function isNavItemActive(pathname: string, item: ServiceNavItem) {
  return (
    pathname === item.activePath || pathname.startsWith(`${item.activePath}/`)
  );
}

export function NavigationItemExamples() {
  const [activePath, setActivePath] = useState('/recommendation');

  const handleSelect =
    (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      setActivePath(href);
    };

  return (
    <div
      className={`flex flex-col gap-[2rem] border p-[1.25rem] ${radius.lg} ${color.border.divider}`}
    >
      <div className='flex flex-wrap items-center justify-between gap-[0.5rem]'>
        <p
          aria-live='polite'
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          현재 활성 경로:{' '}
          <code className={color.text.default}>{activePath}</code> (항목을
          클릭하면 Horizontal · Row · Icon 전체의 <code>aria-current</code>가
          함께 전환됩니다.)
        </p>
      </div>

      {/* 1. Horizontal · PC 상단바 서비스 링크 */}
      <section
        aria-label='Horizontal · PC 상단바 서비스 링크'
        className='flex flex-col gap-[0.75rem]'
      >
        <h4 className={text.body.body2.semibold}>
          Horizontal · PC 상단바 서비스 링크
        </h4>
        <nav
          aria-label='PC 상단바 예제'
          className={`flex flex-wrap items-center justify-between gap-[1.5rem] border px-[1.5rem] py-[1rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
        >
          <div className='flex flex-wrap items-center gap-x-[3.75rem] gap-y-[0.5rem]'>
            <MainLogoIcon
              color='primary'
              width={112}
              height={28}
              aria-hidden='true'
              focusable={false}
            />
            {mainItems.map((item) => (
              <NavigationItem
                key={item.href}
                layout='horizontal'
                label={item.label}
                href={item.href}
                current={isNavItemActive(activePath, item)}
                onClick={handleSelect(item.href)}
              />
            ))}
          </div>
          <div className='flex items-center gap-[1.5rem]'>
            {secondaryItems.map((item) => (
              <NavigationItem
                key={item.href}
                layout='horizontal'
                label={item.label}
                href={item.href}
                current={isNavItemActive(activePath, item)}
                onClick={handleSelect(item.href)}
              />
            ))}
          </div>
        </nav>
      </section>

      {/* 2. Row · PC 사이드바 펼침 · 모바일 메뉴 패널 */}
      <section
        aria-label='Row · PC 사이드바 펼침 · 모바일 메뉴 패널'
        className='flex flex-col gap-[0.75rem]'
      >
        <h4 className={text.body.body2.semibold}>
          Row · PC 사이드바 펼침 · 모바일 메뉴 패널
        </h4>
        <div className='flex flex-wrap items-start gap-[1.5rem]'>
          {/* PC 펼친 사이드바 */}
          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              PC 사이드바 펼침
            </span>
            <nav
              aria-label='PC 사이드바 펼침 예제'
              className={`flex w-[15rem] max-w-full flex-col gap-[1rem] border p-[0.9375rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
            >
              <div className='flex items-center justify-between py-[0.25rem]'>
                <MainLogoIcon
                  color='primary'
                  width={112}
                  height={28}
                  aria-hidden='true'
                  focusable={false}
                />
                <SidebarPanelIcon
                  color='default'
                  width={20}
                  height={20}
                  aria-hidden='true'
                  focusable={false}
                />
              </div>
              <div className='flex flex-col gap-[0.25rem]'>
                {mainItems.map((item) => (
                  <NavigationItem
                    key={item.href}
                    label={item.label}
                    href={item.href}
                    leadingIcon={item.icon}
                    current={isNavItemActive(activePath, item)}
                    onClick={handleSelect(item.href)}
                  />
                ))}
              </div>
              <hr className={`border-0 border-t ${color.border.divider}`} />
              <div className='flex flex-col gap-[0.25rem]'>
                {secondaryItems.map((item) => (
                  <NavigationItem
                    key={item.href}
                    label={item.label}
                    href={item.href}
                    leadingIcon={item.icon}
                    current={isNavItemActive(activePath, item)}
                    onClick={handleSelect(item.href)}
                  />
                ))}
              </div>
            </nav>
          </div>

          {/* 모바일 메뉴 패널 */}
          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              모바일 메뉴 패널
            </span>
            <nav
              aria-label='모바일 메뉴 패널 예제'
              className={`flex w-[18.125rem] max-w-full flex-col gap-[1rem] border p-[0.9375rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
            >
              <div className='flex items-center justify-between py-[0.25rem]'>
                <MainLogoIcon
                  color='primary'
                  width={112}
                  height={28}
                  aria-hidden='true'
                  focusable={false}
                />
                <CloseIcon
                  color='default'
                  width={24}
                  height={24}
                  aria-hidden='true'
                  focusable={false}
                />
              </div>
              <div className='flex flex-col gap-[0.25rem]'>
                {mainItems.map((item) => (
                  <NavigationItem
                    key={item.href}
                    label={item.label}
                    href={item.href}
                    leadingIcon={item.icon}
                    current={isNavItemActive(activePath, item)}
                    onClick={handleSelect(item.href)}
                  />
                ))}
              </div>
              <hr className={`border-0 border-t ${color.border.divider}`} />
              <div className='flex flex-col gap-[0.25rem]'>
                {secondaryItems.map((item) => (
                  <NavigationItem
                    key={item.href}
                    label={item.label}
                    href={item.href}
                    leadingIcon={item.icon}
                    current={isNavItemActive(activePath, item)}
                    onClick={handleSelect(item.href)}
                  />
                ))}
              </div>
            </nav>
          </div>

          {/* showTrailingIcon={false} */}
          <div className='flex w-[13.125rem] max-w-full flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              우측 꺾쇠 숨김 (showTrailingIcon=false)
            </span>
            <div
              className={`flex flex-col gap-[0.25rem] border p-[0.5rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
            >
              <NavigationItem
                label='직무 찾기'
                href='/recommendation'
                leadingIcon={JobSearchIcon}
                showTrailingIcon={false}
                onClick={handleSelect('/recommendation')}
              />
              <NavigationItem
                label='경험 정리'
                href='/experience/workspace'
                leadingIcon={ExperienceIcon}
                showTrailingIcon={false}
                current
                onClick={handleSelect('/experience/workspace')}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Icon · PC 사이드바 접힘 */}
      <section
        aria-label='Icon · PC 사이드바 접힘'
        className='flex flex-col gap-[0.75rem]'
      >
        <h4 className={text.body.body2.semibold}>
          Icon · PC 사이드바 접힘 (Tooltip)
        </h4>
        <div className='flex flex-wrap items-start gap-[1.5rem]'>
          {/* 접힌 사이드바 · 심볼 헤더 */}
          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              기본 (60px · 아이콘 24px)
            </span>
            <nav
              aria-label='접힌 사이드바 기본 예제'
              className={`flex w-[3.75rem] flex-col items-center gap-[0.5rem] border py-[1.25rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
            >
              <span className='mb-[0.75rem] flex size-[2rem] items-center justify-center'>
                <MainLogoSymbolIcon
                  color='primary'
                  width={28}
                  height={28}
                  aria-hidden='true'
                  focusable={false}
                />
              </span>
              <div className='flex flex-col items-center gap-[0.25rem]'>
                {mainItems.map((item) => (
                  <NavigationItem
                    key={item.href}
                    layout='icon'
                    label={item.label}
                    href={item.href}
                    leadingIcon={item.icon}
                    iconSize={24}
                    current={isNavItemActive(activePath, item)}
                    onClick={handleSelect(item.href)}
                  />
                ))}
              </div>
              <hr
                className={`my-[0.25rem] w-[2.75rem] border-0 border-t ${color.border.divider}`}
              />
              {secondaryItems.map((item) => (
                <NavigationItem
                  key={item.href}
                  layout='icon'
                  label={item.label}
                  href={item.href}
                  leadingIcon={item.icon}
                  iconSize={24}
                  current={isNavItemActive(activePath, item)}
                  onClick={handleSelect(item.href)}
                />
              ))}
              <hr
                className={`mt-[0.25rem] w-[2.75rem] border-0 border-t ${color.border.divider}`}
              />
            </nav>
          </div>

          {/* 접힌 사이드바 · 펼치기 토글 헤더 */}
          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              호버 시 펼치기 아이콘
            </span>
            <nav
              aria-label='접힌 사이드바 펼치기 예제'
              className={`flex w-[3.75rem] flex-col items-center gap-[0.5rem] border py-[1.25rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
            >
              <span
                className={`mb-[0.75rem] flex size-[2rem] items-center justify-center ${radius.sm} ${color.bg.hover}`}
              >
                <SidebarPanelIcon
                  color='default'
                  width={20}
                  height={20}
                  aria-hidden='true'
                  focusable={false}
                />
              </span>
              <div className='flex flex-col items-center gap-[0.25rem]'>
                {mainItems.map((item) => (
                  <NavigationItem
                    key={item.href}
                    layout='icon'
                    label={item.label}
                    href={item.href}
                    leadingIcon={item.icon}
                    iconSize={24}
                    current={isNavItemActive(activePath, item)}
                    onClick={handleSelect(item.href)}
                  />
                ))}
              </div>
              <hr
                className={`my-[0.25rem] w-[2.75rem] border-0 border-t ${color.border.divider}`}
              />
              {secondaryItems.map((item) => (
                <NavigationItem
                  key={item.href}
                  layout='icon'
                  label={item.label}
                  href={item.href}
                  leadingIcon={item.icon}
                  iconSize={24}
                  current={isNavItemActive(activePath, item)}
                  onClick={handleSelect(item.href)}
                />
              ))}
              <hr
                className={`mt-[0.25rem] w-[2.75rem] border-0 border-t ${color.border.divider}`}
              />
            </nav>
          </div>

          {/* iconSize 비교 */}
          <div className='flex flex-col gap-[0.5rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              아이콘 크기 비교 (40px 슬롯 내부)
            </span>
            <div className='flex flex-wrap gap-[1rem]'>
              {[24, 28, 32].map((size) => (
                <div
                  key={size}
                  className='flex flex-col items-center gap-[0.25rem]'
                >
                  <span className={text.caption.caption1.regular}>
                    {size}px
                  </span>
                  <NavigationItem
                    layout='icon'
                    label='직무 찾기'
                    href='/recommendation'
                    leadingIcon={JobSearchIcon}
                    iconSize={size}
                    current={size === 24}
                    onClick={handleSelect('/recommendation')}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Unavailable · 준비중인 Row */}
      <section
        aria-label='Unavailable · 준비중인 Row'
        className='flex flex-col gap-[0.5rem]'
      >
        <h4 className={text.body.body2.semibold}>Unavailable · 준비중인 Row</h4>
        <div className='flex flex-wrap gap-[1rem]'>
          <div className='flex w-[13.125rem] max-w-full flex-col gap-[0.25rem]'>
            <span className={text.caption.caption1.regular}>
              상태 라벨 표시
            </span>
            <NavigationItem
              availability='unavailable'
              label='직무 찾기'
              leadingIcon={JobSearchIcon}
              statusLabel='준비중'
            />
          </div>
          <div className='flex w-[13.125rem] max-w-full flex-col gap-[0.25rem]'>
            <span className={text.caption.caption1.regular}>
              상태 라벨 숨김
            </span>
            <NavigationItem
              availability='unavailable'
              label='직무 찾기'
              leadingIcon={JobSearchIcon}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
