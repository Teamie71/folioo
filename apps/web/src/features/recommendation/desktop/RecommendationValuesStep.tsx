'use client';

import { text, vars } from '@folioo/bud-tokens';
import { RecommendationTestHeader } from '../shared/RecommendationTestHeader';

export function RecommendationValuesStep() {
  return (
    <div className='min-h-[100dvh] bg-white'>
      <div className='mx-auto w-[66rem]'>
        <div className='pt-[1.75rem] pb-[1.25rem]'>
          <RecommendationTestHeader />
        </div>

        <div className='mt-[2.5rem] px-[1rem]'>
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h4}>
              어떤 근무 조건을 중요하게 생각하나요?
            </h2>
            <p
              className={text.caption.caption2}
              style={{ color: vars.color.text.secondary }}
            >
              밸런스게임으로 파악한 가치관을 기업 형태 추천에 반영해요.
            </p>
          </div>

          <p className='mt-[1.75rem] text-[4.25rem] leading-none' aria-hidden>
            🤔
          </p>
        </div>
      </div>
    </div>
  );
}
