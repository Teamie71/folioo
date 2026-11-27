'use client';

import { text, vars } from '@folioo/bud-tokens';

export function RecommendationMajorStepMobile() {
  return (
    <div className='min-h-[calc(100dvh-52px)] bg-white pb-[2rem]'>
      <div className='px-[1rem]'>
        <div className='pt-[0.75rem]'>
          {/* <RecommendationMobileProgressBar currentStep={1} /> */}
        </div>

        <h2 style={{ marginTop: '1.5rem' }} className={text.header.h4}>
          전공이 무엇인가요?
        </h2>

        <div className='mt-[0.25rem] flex max-w-[17.375rem] flex-col gap-[1.5rem]'>
          <p
            className={text.caption.caption2}
            style={{ color: vars.color.text.secondary }}
          >
            선택한 전공을 직무 찾기에 반영해요.
            <br />
            일부 전공은 찾기 대상 직무가 한정될 수 있어요.
          </p>

          <div
            className='flex flex-col items-start gap-y-[0.75rem]'
            role='group'
            aria-label='전공 선택'
          >
            {/* {RECOMMENDATION_MAJOR_MOBILE_ROWS.map((row) => (
              <div
                key={row.join('-')}
                className='flex flex-nowrap items-start gap-[0.625rem]'
              >
                {row.map((majorId) => {
                  const major = majorById.get(majorId);
                  if (!major) return null;

                  return (
                    <RecommendationMajorChipItem
                      key={major.id}
                      major={major}
                      selected={selected === major.id}
                      onSelect={setMajorId}
                    />
                  );
                })}
              </div>
            ))} */}
          </div>
        </div>
      </div>

      <div className='mt-[2rem]'>{/* 버튼 컴포넌트 */}</div>
    </div>
  );
}
