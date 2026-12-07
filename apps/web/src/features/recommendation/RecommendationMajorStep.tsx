import { color, text } from '@bud-design/tokens';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationMajorStep({
  isMobile = false,
}: {
  isMobile?: boolean;
}) {
  return (
    <div
      className={
        isMobile
          ? 'min-h-[calc(100dvh-52px)] pb-[2rem]'
          : 'mx-auto min-h-[100dvh] w-[66rem]'
      }
    >
      {!isMobile && (
        <div className='pt-[1.75rem] pb-[1.25rem]'>
          <RecommendationTestHeader />
        </div>
      )}

      <div
        className={`flex flex-col gap-[0.25rem] px-[1rem] ${isMobile ? 'pt-[2.25rem]' : 'mt-[2.5rem]'}`}
      >
        <h2 className={text.header.h4}>전공이 무엇인가요?</h2>
        <p
          className={`${text.caption.caption2} ${color.text.secondary} ${isMobile ? 'max-w-[17.375rem]' : ''}`}
        >
          선택한 전공을 직무 찾기에 반영해요.
          <br />
          일부 전공은 찾기 대상 직무가 한정될 수 있어요.
        </p>
      </div>
    </div>
  );
}
