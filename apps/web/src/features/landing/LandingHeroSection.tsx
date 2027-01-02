import { color, text } from '@bud-design/tokens';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { LandingLoginButton } from './LandingLoginButton';
import { LandingServiceList } from './LandingServiceList';

export function LandingHeroSection() {
  return (
    <section className='pt-[5rem] pb-[3.75rem] md:pt-[10rem]'>
      <LayoutContainer>
        <ContentContainer className='max-md:max-w-[20.5rem]'>
          <div className='text-center'>
            <h1
              className={`md:text-(length:--bud-typography-display-size)/(--bud-typography-display-line-height) ${text.header.h2}`}
            >
              당신의 모든 경험을
              <br />
              무한한 취업 경쟁력으로
            </h1>
            <p
              className={`mt-[1.25rem] text-balance break-keep max-md:text-(--bud-color-text-secondary) md:mt-[3.125rem] md:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) md:font-bold ${color.text.default} ${text.body.body2.regular}`}
            >
              Folioo의 AI 컨설턴트가 당신의 경험과 역량을{' '}
              <br className='md:hidden' />
              가장 효과적으로 활용할 수 있도록 도와드려요.
            </p>
            <LandingLoginButton className='mt-[3.75rem] md:mt-[3.25rem]'>
              무료로 시작하기
            </LandingLoginButton>
          </div>
          <LandingServiceList />
        </ContentContainer>
      </LayoutContainer>
    </section>
  );
}
