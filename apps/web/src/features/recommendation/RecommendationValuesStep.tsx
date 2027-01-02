import { ContentContainer } from '@/components/layout/ContentContainer';
import { color, text } from '@bud-design/tokens';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationValuesStep() {
  return (
    <ContentContainer className='min-h-[calc(100dvh-3.5rem)] pb-[2rem] md:min-h-[100dvh] md:pb-0'>
      <div className='pt-[1.75rem] pb-[1.25rem] max-md:hidden'>
        <RecommendationTestHeader />
      </div>

      <div className='px-[1rem] pt-[2.25rem] md:mt-[2.5rem] md:pt-0'>
        <div className='flex flex-col gap-[0.25rem]'>
          <h2 className={text.header.h4}>
            어떤 근무 조건을 중요하게 생각하나요?
          </h2>
          <p className={`${text.caption.caption2} ${color.text.secondary}`}>
            밸런스게임으로 파악한 가치관을 기업 형태 추천에 반영해요.
          </p>
        </div>

        <p
          className='mt-[1.75rem] text-[4.25rem] leading-none max-md:text-center'
          aria-hidden
        >
          🤔
        </p>
      </div>
    </ContentContainer>
  );
}
