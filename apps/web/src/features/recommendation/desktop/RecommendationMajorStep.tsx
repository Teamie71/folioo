'use client';

import { RecommendationTestHeader } from '../shared/RecommendationTestHeader';
import { text, vars } from '@folioo/bud-tokens';

export function RecommendationMajorStep() {
  return (
    <div className='min-h-[100dvh] bg-white'>
      <div className='mx-auto w-[66rem]'>
        <div className='pt-[1.75rem] pb-[1.25rem]'>
          <RecommendationTestHeader />
        </div>

        <div className='mt-[2.5rem] px-[1rem]'>
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h4}>전공이 무엇인가요?</h2>
            <p
              className={text.caption.caption2}
              style={{ color: vars.color.text.secondary }}
            >
              선택한 전공을 직무 찾기에 반영해요.
              <br />
              일부 전공은 찾기 대상 직무가 한정될 수 있어요.
            </p>
          </div>

          {/* <ToggleGroup
            type='single'
            value={selected}
            onValueChange={(value) => {
              if (!value) return;
              setMajorId(value);
            }}
            className='mt-[1.5rem] flex max-w-[26.8125rem] flex-col items-start gap-y-[0.75rem]'
          >
            {anyMajor && (
              <ToggleGroupItem
                key={anyMajor.id}
                value={anyMajor.id}
                className={MAJOR_CHIP_CLS}
              >
                <MajorChipLabel label={anyMajor.label} />
              </ToggleGroupItem>
            )}
            <div className='flex flex-wrap items-start justify-start gap-x-[0.625rem] gap-y-[0.75rem]'>
              {otherMajors.map((major) => (
                <ToggleGroupItem
                  key={major.id}
                  value={major.id}
                  className={MAJOR_CHIP_CLS}
                >
                  <MajorChipLabel label={major.label} />
                </ToggleGroupItem>
              ))}
            </div>
          </ToggleGroup> */}

          <div className='mt-[3.75rem]'>{/* 버튼 컴포넌트 */}</div>
        </div>
      </div>
    </div>
  );
}
