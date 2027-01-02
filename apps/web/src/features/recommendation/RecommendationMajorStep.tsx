import { ContentContainer } from '@/components/layout/ContentContainer';
import { color, text } from '@bud-design/tokens';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationMajorStep() {
  return (
    <ContentContainer className='min-h-[calc(100dvh-3.5rem)] pb-[2rem] md:min-h-[100dvh] md:pb-0'>
      <div className='pt-[1.75rem] pb-[1.25rem] max-md:hidden'>
        <RecommendationTestHeader />
      </div>

      <div className='flex flex-col gap-[0.25rem] px-[1rem] pt-[2.25rem] md:mt-[2.5rem] md:pt-0'>
        <h2 className={text.header.h4}>전공이 무엇인가요?</h2>
        <p
          className={`${text.caption.caption2} ${color.text.secondary} max-md:max-w-[17.375rem]`}
        >
          선택한 전공을 직무 찾기에 반영해요.
          <br />
          일부 전공은 찾기 대상 직무가 한정될 수 있어요.
        </p>
      </div>
    </ContentContainer>
  );
}
