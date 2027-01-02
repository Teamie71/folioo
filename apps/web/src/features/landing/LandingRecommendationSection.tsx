import { text } from '@bud-design/tokens';
import Image from 'next/image';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { LandingIntroduction } from './LandingIntroduction';

const TEST_STEPS = [
  '01 전공 선택',
  '02 흥미 유형 검사',
  '03 근무 조건 밸런스게임',
];

const H3_ON_PC =
  'md:text-(length:--bud-typography-header-h3-size)/(--bud-typography-header-h3-line-height)';

export function LandingRecommendationSection() {
  return (
    <section
      id='recommendation-introduction'
      className='py-[3.75rem] md:scroll-mt-[5rem] md:py-[10rem]'
    >
      <LayoutContainer>
        <ContentContainer className='max-md:max-w-[20.5rem]'>
          <LandingIntroduction
            label='직무 찾기'
            title={'어렵고 막막한 진로 고민,\n3분 테스트로 찾는 나의 직무'}
            action='테스트 시작하기'
            href='/recommendation'
          />
          <div className='mt-[2.5rem] grid items-center gap-[1.25rem] md:mt-[3.75rem] md:grid-cols-[minmax(0,43.75rem)_max-content] md:gap-[2rem] xl:gap-[5.5rem]'>
            <Image
              src='/images/landing-recommendation.png'
              alt='직무 찾기 결과 화면 예시. 나의 성향, 맞는 직무와 기업 형태를 보여준다.'
              width={1400}
              height={1040}
              sizes='(min-width: 48rem) 43.75rem, 20.5rem'
              className='w-full'
            />
            <div>
              <ol
                className={`relative leading-[2] before:absolute before:inset-y-[0.5lh] before:left-[0.21875rem] before:w-px before:bg-(--bud-color-border-divider) md:text-(length:--bud-typography-body-body1-regular-size) ${text.body.body2.regular}`}
              >
                {TEST_STEPS.map((step) => (
                  <li
                    key={step}
                    className='relative pl-[1.25rem] before:absolute before:top-1/2 before:left-0 before:size-[0.5rem] before:-translate-y-1/2 before:rounded-full before:bg-(--bud-color-border-divider)'
                  >
                    {step}
                  </li>
                ))}
              </ol>
              <p
                className={`mt-[0.5rem] md:mt-[0.75rem] ${H3_ON_PC} ${text.header.h5}`}
              >
                3단계 테스트로 3분 만에!
              </p>
              <p
                className={`mt-[2.5rem] md:mt-[6.1875rem] ${H3_ON_PC} ${text.header.h5}`}
              >
                나의 성향에 딱 맞는 직무와
                <br />
                기업 형태를 찾아보세요.
              </p>
            </div>
          </div>
        </ContentContainer>
      </LayoutContainer>
    </section>
  );
}
