'use client';

import { text, vars } from '@folioo/bud-tokens';

export function RecommendationValuesStepMobile() {
  return (
    <div className='min-h-[calc(100dvh-52px)] bg-white pb-[2rem]'>
      <div className='px-[1rem] pt-[0.75rem]'>
        <div className='mt-[1.5rem] flex flex-col items-center gap-[1.75rem]'>
          <div className='flex w-full flex-col gap-[0.25rem]'>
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

          <p className='text-[4.25rem] leading-none' aria-hidden>
            🤔
          </p>
        </div>

        <div className='mt-[1.75rem]'></div>
      </div>
    </div>
  );
}
