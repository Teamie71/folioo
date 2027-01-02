import { ContentContainer } from '@/components/layout/ContentContainer';
import { color, text } from '@bud-design/tokens';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationInterestStep() {
  return (
    <ContentContainer className='min-h-[calc(100dvh-3.5rem)] pb-[2rem] md:min-h-[100dvh] md:pb-[4rem]'>
      <div className='sticky top-0 z-10 pt-[1.75rem] pb-[1.25rem] max-md:hidden'>
        <RecommendationTestHeader />
      </div>

      <div className='flex flex-col gap-[0.25rem] px-[1rem] pt-[2.25rem] md:mt-[2.5rem] md:pt-0'>
        <h2 className={text.header.h4}>어떤 일에 흥미를 느끼나요?</h2>
        <p className={`${text.caption.caption2} ${color.text.secondary}`}>
          Holland 흥미 이론에 따라 파악한 유형을 직무 찾기에 반영해요.
        </p>
      </div>
    </ContentContainer>
  );
}
