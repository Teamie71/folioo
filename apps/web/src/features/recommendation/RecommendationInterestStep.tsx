import { ContentContainer } from '@/components/layout/ContentContainer';
import { color, text } from '@bud-design/tokens';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationInterestStep({
  isMobile = false,
}: {
  isMobile?: boolean;
}) {
  return (
    <ContentContainer
      className={
        isMobile
          ? 'min-h-[calc(100dvh-52px)] pb-[2rem]'
          : 'min-h-[100dvh] pb-[4rem]'
      }
    >
      {!isMobile && (
        <div className='sticky top-0 z-10 pt-[1.75rem] pb-[1.25rem]'>
          <RecommendationTestHeader />
        </div>
      )}

      <div
        className={`flex flex-col gap-[0.25rem] px-[1rem] ${isMobile ? 'pt-[2.25rem]' : 'mt-[2.5rem]'}`}
      >
        <h2 className={text.header.h4}>어떤 일에 흥미를 느끼나요?</h2>
        <p className={`${text.caption.caption2} ${color.text.secondary}`}>
          Holland 흥미 이론에 따라 파악한 유형을 직무 찾기에 반영해요.
        </p>
      </div>
    </ContentContainer>
  );
}
