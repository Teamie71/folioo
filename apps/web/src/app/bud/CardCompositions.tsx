import { useId, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { TextField } from '@bud-design/ui';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { Card } from '@/components/bud/Card/Card';
import {
  ChevronRightIcon,
  CorrectionPortfolioIcon,
  ExperienceIcon,
  JobSearchIcon,
  NumberBadge1Icon,
  NumberBadge2Icon,
  NumberBadge3Icon,
  StarIcon,
} from '@/components/bud/Icons';
import { RadioGroup } from '@/components/bud/Select/RadioGroup';

import { ActivityDetailExample } from './ActivityDetailExample';
import { LandingFaqExample } from './LandingFaqExample';
import { RecommendationResultExample } from './RecommendationResultExample';
import { CardWalkthrough, ExperienceMapCard } from './CardScreenExamples';
import * as styles from './CardCompositions.css';

const services = [
  {
    title: '직무 찾기',
    Icon: JobSearchIcon,
    width: 89,
    height: 89,
    body: '어렵고 막막한 진로 고민,\n3분 테스트로 찾는 나의 직무',
    action: '테스트 시작하기',
    href: '#card-balance',
  },
  {
    title: '경험 정리',
    Icon: ExperienceIcon,
    width: 107.5,
    height: 100,
    body: '흩어진 경험의 기록을 모아\n취업 준비의 핵심 자산으로',
    action: '경험 정리하기',
    href: '#card-prompts',
  },
  {
    title: '포트폴리오 첨삭',
    Icon: CorrectionPortfolioIcon,
    width: 81,
    height: 72,
    body: '매번 새로 쓰는 부담 없이,\n공고마다 빠르게, 맞춤 전략으로',
    action: '첨삭 의뢰하기',
    href: '#card-examples',
  },
];

const ranks = [
  {
    label: '워라밸',
    Badge: NumberBadge1Icon,
    tint: '#ffbf00',
    order: 2,
    height: '7.5rem',
    badge: 35,
  },
  {
    label: '보상',
    Badge: NumberBadge2Icon,
    tint: '#c1b3b3',
    order: 1,
    height: '5.3125rem',
    badge: 30,
  },
  {
    label: '안정',
    Badge: NumberBadge3Icon,
    tint: '#d3a663',
    order: 3,
    height: '4.25rem',
    badge: 24,
  },
];

const prompts = [
  [
    '채팅에 나의 경험 입력하기',
    '고객 문의 200건을 살펴보니 비슷한 질문이 많아서 안내 문구를 바꿨고, 반복 문의가 30% 줄었어.',
    '팀원마다 자료 정리 방식이 달라서 공용 템플릿을 만들었어.',
  ],
  [
    '파일로 나의 경험 업로드하기',
    '이 자기소개서에서 사용한 소재를 경험으로 정리해줘.',
    '이 회의록을 바탕으로 문제 해결 경험을 정리해줘.',
  ],
];

export function CardCompositions() {
  const gradientId = useId();
  const [draft, setDraft] = useState('');
  return (
    <>
      <h4 className={text.header.h5}>추천 직무 · 기업 형태</h4>
      <div className='max-w-[46.625rem]'>
        <RecommendationResultExample />
      </div>
      <h4 id='card-balance' className={text.header.h5}>
        가치관 밸런스
      </h4>
      <RadioGroup
        appearance='card'
        aria-label='더 중요한 근무조건'
        optionsClassName='grid gap-4 md:grid-cols-2'
        options={[
          {
            value: 'salary',
            label: '높은 연봉',
            description:
              '초봉이 평균의 1.5배지만, 매일 야근하고 주말에도 연락을 받아요.',
          },
          {
            value: 'balance',
            label: '워라밸',
            description:
              '초봉은 평균 수준이지만, 매일 정시에 퇴근하고 주말을 자유롭게 보내요.',
          },
        ]}
      />
      <h4 className={text.header.h5}>추천 결과 · 근무조건 순위</h4>
      <ol className='mx-auto grid w-full max-w-[20.4375rem] grid-cols-3 items-end gap-1.5 pt-3'>
        {ranks.map(({ label, Badge, tint, order, height, badge }, i) => (
          <li
            key={label}
            className={`relative flex flex-col items-center gap-3 ${text.body.body2.semibold} ${styles.podium}`}
            style={{
              order,
              height,
              paddingTop:
                i === 0 ? '2.1875rem' : i === 1 ? '1.875rem' : '1.5rem',
            }}
          >
            <Badge
              aria-hidden
              focusable={false}
              width={badge}
              height={badge}
              className={`absolute rounded-full ${color.bg.default}`}
              style={{ top: i === 2 ? -8 : -12, color: tint }}
            />
            <span className='sr-only'>{i + 1}위</span>
            {label}
            {i === 0 && <StarIcon aria-hidden focusable={false} />}
          </li>
        ))}
      </ol>
      <h4 id='card-landing' className={text.header.h5}>
        랜딩 · 서비스 소개
      </h4>
      {/* 공통 단색 아이콘의 도형을 유지하고 서비스 소개에서만 그라데이션을 입힌다. */}
      <div className='relative grid gap-6 lg:grid-cols-3'>
        <svg
          aria-hidden='true'
          focusable='false'
          width='0'
          height='0'
          className='absolute'
        >
          <defs>
            <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
              <stop stopColor='#3C69C3' />
              <stop offset='1' stopColor='#A2AEFB' />
            </linearGradient>
          </defs>
        </svg>
        {services.map((service) => (
          <Card
            key={service.title}
            surface='elevated'
            className={styles.serviceCard}
          >
            <div className='flex min-h-[25.125rem] grow flex-col items-center justify-evenly gap-3 p-4 text-center'>
              <h5 className={text.header.h3}>{service.title}</h5>
              <div className='grid size-[7.5rem] place-items-center'>
                <service.Icon
                  aria-hidden
                  focusable={false}
                  width={service.width}
                  height={service.height}
                  preserveAspectRatio='none'
                  className={`${styles.serviceIllustration} ${service.Icon === JobSearchIcon ? '' : 'opacity-75'}`}
                  style={{ fill: `url(#${gradientId}) currentColor` }}
                />
              </div>
              <p className={`whitespace-pre-line ${text.body.body2.regular}`}>
                {service.body}
              </p>
              <ActionButton
                variant='brandOutline'
                href={service.href}
                icon={<ChevronRightIcon />}
                iconPosition='trailing'
              >
                {service.action}
              </ActionButton>
            </div>
          </Card>
        ))}
      </div>
      <h4 className={text.header.h5}>랜딩 · How It Works</h4>
      <CardWalkthrough />
      <h4 className={text.header.h5}>랜딩 FAQ · PC</h4>
      <div className='max-w-[66rem]'>
        <LandingFaqExample />
      </div>
      <h4 className={text.header.h5}>랜딩 FAQ · 모바일</h4>
      <div className='max-w-[20.5rem]'>
        <LandingFaqExample />
      </div>
      <h4 id='card-prompts' className={text.header.h5}>
        경험 정리 · 프롬프트 예시
      </h4>
      <div
        className={`grid gap-5 p-5 md:grid-cols-2 ${color.bg.subtle} ${radius.xl}`}
      >
        {prompts.map(([label, ...examples]) => (
          <div key={label} className='flex flex-col gap-3'>
            <h5 className={text.body.body2.semibold}>{label}</h5>
            {examples.map((example) => (
              <ActionButton
                key={example}
                size='s'
                variant='neutralOutline'
                width='fill'
                className={styles.prompt}
                onClick={() => setDraft(example)}
              >
                {example}
              </ActionButton>
            ))}
          </div>
        ))}
        <div
          className={`min-w-0 ${radius.lg} ${color.bg.default} ${text.textfield} md:col-span-2`}
        >
          <TextField.Input
            aria-label='경험 입력'
            className='rounded-[inherit] p-4 [font:inherit]'
            placeholder='예시를 선택하거나 직접 입력해 보세요.'
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
        </div>
      </div>
      <h4 id='card-experience' className={text.header.h5}>
        경험 정리 · 모바일 활동 상세
      </h4>
      <div className='max-w-[20.5rem]'>
        <ActivityDetailExample />
      </div>
      <h4 className={text.header.h5}>경험 맵 · 빠른 미리보기</h4>
      <ExperienceMapCard />
    </>
  );
}
