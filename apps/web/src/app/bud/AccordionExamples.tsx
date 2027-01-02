'use client';

import type { ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { CheckCircleIcon, MinusIcon } from '@/components/bud/Icons';
import { Accordion } from '@/components/bud/Select/Accordion';
import { LandingFaqList } from '@/features/landing/LandingFaqList';
import { ActivityDetailExample } from './ActivityDetailExample';
import { RecommendationResultExample } from './RecommendationResultExample';
import { SignupTermsExample } from './SignupTermsExample';

const agentSelectedExperiences = [
  { summary: '사용자 문의 200건 분석 및 안내 개선', selected: true },
  { summary: '디자인 시스템 컴포넌트 토큰 통합', selected: true },
  { summary: '온보딩 설문 문항 초안 정리', selected: false },
] as const;

function AgentSelectedExperienceCard({
  defaultOpen = false,
  timedOut = false,
}: {
  defaultOpen?: boolean;
  timedOut?: boolean;
}) {
  const items = timedOut
    ? agentSelectedExperiences.map((item) => ({ ...item, selected: true }))
    : agentSelectedExperiences;

  return (
    <div
      className={`flex w-full max-w-[25rem] flex-col gap-[0.5rem] border px-[1.25rem] py-[2rem] ${radius.lg} ${color.border.button} ${color.bg.subtle}`}
    >
      <Accordion
        plainLayout='inline'
        headingLevel={5}
        defaultValue={defaultOpen ? 'selected' : null}
        items={[
          {
            value: 'selected',
            title: '선택된 경험',
            content: (
              <div className='flex flex-col gap-[0.5rem]'>
                {timedOut && (
                  <p
                    className={`${text.caption.caption2} ${color.text.default}`}
                  >
                    대기 시간이 만료되어 모든 경험이 선택되었어요.
                  </p>
                )}
                <ul className='flex flex-col'>
                  {items.map(({ summary, selected }) => (
                    <li
                      key={summary}
                      className={`flex items-center gap-[0.5rem] ${selected ? color.text.default : color.text.secondary}`}
                    >
                      {selected ? (
                        <CheckCircleIcon
                          width={16}
                          height={16}
                          color='strong'
                          className='shrink-0'
                          aria-hidden
                        />
                      ) : (
                        <MinusIcon
                          width={16}
                          height={16}
                          color='default'
                          className='shrink-0'
                          aria-hidden
                        />
                      )}
                      <span>{summary}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ),
          },
        ]}
      />
      <p className={`${text.body.body2.regular} ${color.text.default}`}>
        {timedOut
          ? '파일 내의 모든 경험을 바탕으로 핵심 성과 문장을 정리해 볼게요.'
          : '선택하신 두 가지 경험을 바탕으로 핵심 성과 문장을 먼저 정리해 볼게요.'}
      </p>
    </div>
  );
}

function Example({
  title,
  children,
  className = '',
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col gap-[1rem] ${className}`}
    >
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
    </section>
  );
}

export function AccordionExamples() {
  return (
    <div className='flex flex-col gap-[2rem]'>
      <Example title='가입 약관 상세' className='w-full max-w-[66rem]'>
        <SignupTermsExample />
      </Example>
      <Example title='랜딩 FAQ' className='w-full max-w-[66rem]'>
        <LandingFaqList headingLevel={5} />
      </Example>
      <Example title='추천 결과' className='w-full max-w-[46.625rem]'>
        <RecommendationResultExample />
      </Example>
      <Example title='모바일 경험 정리' className='w-full max-w-[20.5rem]'>
        <ActivityDetailExample />
      </Example>
      <Example title='에이전트 선택된 경험' className='w-full max-w-[52rem]'>
        <div className='flex flex-wrap items-start gap-[1.5rem]'>
          <AgentSelectedExperienceCard />
          <AgentSelectedExperienceCard defaultOpen />
          <AgentSelectedExperienceCard defaultOpen timedOut />
        </div>
      </Example>
    </div>
  );
}
