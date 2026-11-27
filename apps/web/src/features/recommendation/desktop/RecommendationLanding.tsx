'use client';

import { text, vars } from '@folioo/bud-tokens';
import { RecommendationLandingIllustration } from '../shared/RecommendationLandingIllustration';

export function RecommendationLanding() {
  return (
    <div
      className='flex min-h-[100dvh] w-full items-center justify-center'
      style={{ background: vars.color.bg.default }}
    >
      <div className='flex w-[18.625rem] flex-col items-center gap-[1.75rem]'>
        <div className='flex w-full flex-col items-center gap-[1rem] text-center'>
          <p className={text.body.body2.semibold}>
            전공, 흥미, 선호 조건으로 3분 만에 알아보는
          </p>
          <h1 className={text.header.h3}>나에게 딱 맞는 직무 찾기 테스트</h1>
        </div>

        <RecommendationLandingIllustration />
      </div>
    </div>
  );
}
