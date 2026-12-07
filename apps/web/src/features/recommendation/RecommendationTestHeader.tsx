import { text } from '@bud-design/tokens';

export function RecommendationTestHeader() {
  return (
    <div className='flex flex-col'>
      <h1 className={text.header.h4}>직무 찾기</h1>
      <div className='mt-[1.25rem]'>
        {/* <StepProgressBar
          steps={[...RECOMMENDATION_TEST_STEPS]}
          currentStep={currentStep}
          hideLabels={hideStepLabels}
        /> */}
      </div>
    </div>
  );
}
