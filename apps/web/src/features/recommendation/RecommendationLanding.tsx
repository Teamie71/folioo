import { text } from '@bud-design/tokens';
import { RecommendationLandingIllustration } from './RecommendationLandingIllustration';

export function RecommendationLanding() {
  return (
    <div className='flex min-h-[calc(100dvh-3.5rem)] w-full flex-col items-center px-[1rem] pt-[5rem] md:min-h-[100dvh] md:flex-row md:justify-center md:px-0 md:pt-0'>
      <div className='flex w-full max-w-[17.3125rem] flex-col items-center gap-[1.75rem] md:w-[18.625rem] md:max-w-none'>
        <div className='flex w-full flex-col items-center gap-[1rem] text-center'>
          <p className={text.body.body2.semibold}>
            전공, 흥미, 선호 조건으로 3분 만에 알아보는
          </p>
          <h1 className={text.header.h3}>
            나에게 딱 맞는 <br className='md:hidden' />
            직무 찾기 테스트
          </h1>
        </div>

        <RecommendationLandingIllustration />
      </div>
    </div>
  );
}
