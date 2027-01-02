import { text, vars } from '@bud-design/tokens';

/** 공유받은 결과를 보는 사람에게 직무 찾기 테스트를 권한다. */
export function RecommendationTestInvitation() {
  return (
    <section
      aria-label='직무 찾기 테스트 안내'
      className='min-h-[9.375rem] w-full px-[1rem] py-[1.25rem]'
      style={{
        backgroundImage: `linear-gradient(180deg, ${vars.color.bg.default}, color-mix(in srgb, ${vars.color.bg.primary} 20%, ${vars.color.bg.default}))`,
      }}
    >
      <p className={`${text.caption.caption1.regular} text-center`}>
        전공,흥미,선호 조건 기반으로
        <br />내 맞춤 직무를 3분 만에 찾아보세요!
      </p>
    </section>
  );
}
