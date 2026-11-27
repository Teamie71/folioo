'use client';

import { text, vars } from '@folioo/bud-tokens';
import { RecommendationLandingIllustration } from '../shared/RecommendationLandingIllustration';

export function RecommendationLandingMobile() {
  return (
    <div
      className='flex min-h-[calc(100dvh-52px)] w-full flex-col items-center px-[1rem] pt-[5rem]'
      style={{ background: vars.color.bg.default }}
    >
      <div className='flex w-full max-w-[17.3125rem] flex-col items-center gap-[1.75rem]'>
        <div className='flex w-full flex-col items-center gap-[1rem] text-center'>
          <p className={text.body.body2.semibold}>
            전공, 흥미, 선호 조건으로 3분 만에 알아보는
          </p>
          <h1 className={text.header.h3}>
            <span className='block'>나에게 딱 맞는</span>
            <span className='block'>직무 찾기 테스트</span>
          </h1>
        </div>

        <RecommendationLandingIllustration />
      </div>
    </div>
  );
}
