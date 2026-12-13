'use client';

import type { ReactNode } from 'react';
import { text } from '@bud-design/tokens';
import { ActivityDetailExample } from './ActivityDetailExample';
import { LandingFaqExample } from './LandingFaqExample';
import { RecommendationResultExample } from './RecommendationResultExample';
import { SignupTermsExample } from './SignupTermsExample';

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
        <LandingFaqExample />
      </Example>
      <Example title='추천 결과' className='w-full max-w-[46.625rem]'>
        <RecommendationResultExample />
      </Example>
      <Example title='모바일 경험 정리' className='w-full max-w-[20.5rem]'>
        <ActivityDetailExample />
      </Example>
    </div>
  );
}
