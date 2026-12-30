import { ContentContainer } from '@/components/layout/ContentContainer';
import { color, text } from '@bud-design/tokens';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationValuesStep({
  isMobile = false,
}: {
  isMobile?: boolean;
}) {
  return (
    <ContentContainer
      className={
        isMobile ? 'min-h-[calc(100dvh-52px)] pb-[2rem]' : 'min-h-[100dvh]'
      }
    >
      {!isMobile && (
        <div className='pt-[1.75rem] pb-[1.25rem]'>
          <RecommendationTestHeader />
        </div>
      )}

      <div className={`px-[1rem] ${isMobile ? 'pt-[2.25rem]' : 'mt-[2.5rem]'}`}>
        <div className='flex flex-col gap-[0.25rem]'>
          <h2 className={text.header.h4}>
            어떤 근무 조건을 중요하게 생각하나요?
          </h2>
          <p className={`${text.caption.caption2} ${color.text.secondary}`}>
            밸런스게임으로 파악한 가치관을 기업 형태 추천에 반영해요.
          </p>
        </div>

        <p
          className={`mt-[1.75rem] text-[4.25rem] leading-none ${isMobile ? 'text-center' : ''}`}
          aria-hidden
        >
          🤔
        </p>
      </div>
    </ContentContainer>
  );
}
