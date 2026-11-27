'use client';

import { text, vars } from '@folioo/bud-tokens';

export function RecommendationInterestStepMobile() {
  return (
    <div className='min-h-[calc(100dvh-52px)] pb-[2rem]'>
      <div className='px-[1rem]'>
        <div className='pt-[0.75rem]'></div>

        <div className='mt-[1.5rem] flex flex-col gap-[1.5rem]'>
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h4}>어떤 일에 흥미를 느끼나요?</h2>
            <p
              className={text.caption.caption2}
              style={{ color: vars.color.text.secondary }}
            >
              Holland 흥미 이론에 따라 파악한 유형을 직무 찾기에 반영해요.
            </p>
          </div>

          <div className='flex flex-col'></div>
        </div>
      </div>

      <div className='mt-[2rem]'></div>
    </div>
  );
}
