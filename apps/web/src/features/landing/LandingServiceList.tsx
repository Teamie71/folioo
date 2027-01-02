'use client';

import { text } from '@bud-design/tokens';
import Link from 'next/link';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { Card } from '@/components/bud/Card/Card';
import { LandingFadeIn } from './LandingFadeIn';
import { LandingServiceIcon } from './LandingServiceIcon';

const SERVICES = [
  {
    title: '직무 찾기',
    description: '어렵고 막막한 진로 고민,\n3분 테스트로 찾는 나의 직무',
    action: '테스트 시작하기',
    // TODO: 저장된 결과가 있으면 결과 화면으로 보낸다. 직무 찾기를 이관할 때 연결한다.
    href: '/recommendation',
    introductionId: 'recommendation-introduction',
    service: 'recommendation',
  },
  {
    title: '경험 정리',
    description: '흩어진 경험의 기록을 모아\n취업 준비의 핵심 자산으로',
    action: '경험 정리하기',
    href: '/experience',
    introductionId: 'experience-introduction',
    service: 'experience',
  },
  {
    title: '포트폴리오 첨삭',
    description: '매번 새로 쓰는 부담 없이,\n공고마다 빠르게, 맞춤 전략으로',
    action: '첨삭 의뢰하기',
    href: '/correction/new',
    introductionId: 'correction-introduction',
    service: 'correction',
  },
] as const;

const scrollToIntroduction = (id: string) => {
  const isMotionReduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: isMotionReduced ? 'auto' : 'smooth' });
};

/** 서비스 카드 세 개. 카드를 누르면 소개 구역으로 내려가고, 버튼을 누르면 기능으로 이동한다. */
export function LandingServiceList() {
  return (
    <LandingFadeIn
      className='mt-[5rem] grid gap-[1.5rem] md:mt-[4.5rem] md:grid-cols-3'
      delay={0.2}
    >
      {SERVICES.map(
        ({ title, description, action, href, introductionId, service }) => (
          // 카드가 떠올라도 마우스가 벗어나지 않게, 움직이지 않는 바깥 상자에서 hover를 받는다.
          <div key={title} className='group grid'>
            <Card
              surface='elevated'
              className='transition-transform duration-300 ease-[ease-out] group-hover:-translate-y-[0.5rem] motion-reduce:translate-none motion-reduce:transition-none [&>div]:grow [&>div]:rounded-(--bud-radius-2xl) [&>div]:shadow-(--bud-shadow-chat-card)'
            >
              <div className='relative grid h-full grid-cols-[minmax(0,1fr)_3.75rem] px-[2rem] py-[1.75rem] md:flex md:flex-col md:items-center md:px-[0.75rem] md:py-[2.5rem] md:text-center'>
                <h2
                  className={`md:text-(length:--bud-typography-header-h2-size)/(--bud-typography-header-h2-line-height) ${text.header.h5}`}
                >
                  {/* 버튼 영역을 카드 전체로 넓힌다. */}
                  <button
                    type='button'
                    aria-label={`${title} 소개 보기`}
                    className='cursor-pointer outline-none after:absolute after:inset-0 after:rounded-(--bud-radius-2xl) focus-visible:after:outline-2 focus-visible:after:outline-(--bud-color-border-focus)'
                    onClick={() => scrollToIntroduction(introductionId)}
                  >
                    {title}
                  </button>
                </h2>
                <div className='row-span-2 flex size-[3.75rem] items-center justify-center md:my-[1.5rem] md:size-[7.5rem]'>
                  <LandingServiceIcon service={service} />
                </div>
                <p
                  className={`mt-[0.75rem] break-keep whitespace-pre-line md:mt-0 md:text-(length:--bud-typography-body-body2-regular-size)/(--bud-typography-body-body2-regular-line-height) ${text.caption.caption1.regular}`}
                >
                  {description}
                </p>
                <div className='relative col-span-2 mt-[1rem] justify-self-center md:mt-auto md:pt-[1.375rem]'>
                  <ActionButton
                    href={href}
                    linkComponent={Link}
                    variant='brandOutline'
                  >
                    {action} <span aria-hidden='true'>→</span>
                  </ActionButton>
                </div>
              </div>
            </Card>
          </div>
        ),
      )}
    </LandingFadeIn>
  );
}
