'use client';

import { RecommendationTestHeader } from '../shared/RecommendationTestHeader';
import { text, vars } from '@folioo/bud-tokens';

export function RecommendationInterestStep() {
  return (
    <div className='min-h-[100dvh] pb-[4rem]'>
      <div className='mx-auto w-[66rem]'>
        <div className='sticky top-0 z-10 pt-[1.75rem] pb-[1.25rem]'>
          <RecommendationTestHeader />
        </div>

        <div className='mt-[2.5rem] px-[1rem]'>
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h4}>어떤 일에 흥미를 느끼나요?</h2>
            <p
              className={text.caption.caption2}
              style={{ color: vars.color.text.secondary }}
            >
              Holland 흥미 이론에 따라 파악한 유형을 직무 찾기에 반영해요.
            </p>
          </div>
        </div>

        <div className='mt-[1.5rem]'></div>

        <div className='mt-[2rem] flex justify-end px-[1rem]'></div>
      </div>
    </div>
  );
}
