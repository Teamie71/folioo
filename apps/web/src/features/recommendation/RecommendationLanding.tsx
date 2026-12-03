import { text } from '@folioo/bud-tokens';
import { RecommendationLandingIllustration } from './RecommendationLandingIllustration';

export function RecommendationLanding({
  isMobile = false,
}: {
  isMobile?: boolean;
}) {
  return (
    <div
      className={`flex w-full items-center ${isMobile ? 'min-h-[calc(100dvh-52px)] flex-col px-[1rem] pt-[5rem]' : 'min-h-[100dvh] justify-center'}`}
    >
      <div
        className={`flex flex-col items-center gap-[1.75rem] ${isMobile ? 'w-full max-w-[17.3125rem]' : 'w-[18.625rem]'}`}
      >
        <div className='flex w-full flex-col items-center gap-[1rem] text-center'>
          <p className={text.body.body2.semibold}>
            전공, 흥미, 선호 조건으로 3분 만에 알아보는
          </p>
          <h1 className={text.header.h3}>
            나에게 딱 맞는{isMobile ? <br /> : ' '}직무 찾기 테스트
          </h1>
        </div>

        <RecommendationLandingIllustration />
      </div>
    </div>
  );
}
