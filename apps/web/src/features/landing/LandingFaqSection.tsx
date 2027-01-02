import { color, text } from '@bud-design/tokens';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { LandingFadeIn } from './LandingFadeIn';
import { LandingFaqList } from './LandingFaqList';

export function LandingFaqSection() {
  return (
    <section className='pt-[3.75rem] md:pt-[7.5rem]'>
      <LayoutContainer>
        <ContentContainer className='max-md:max-w-[20.5rem]'>
          <p
            className={`text-center md:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) ${color.text.primary} ${text.caption.caption1.bold}`}
          >
            FAQ
          </p>
          <h2
            className={`mt-[0.25rem] text-center md:mt-[0.5rem] md:text-(length:--bud-typography-header-h1-size)/(--bud-typography-header-h1-line-height) ${text.header.h4}`}
          >
            자주 묻는 질문
          </h2>
          <LandingFadeIn className='mt-[2.5rem] md:mt-[5rem]'>
            <LandingFaqList headingLevel={3} />
          </LandingFadeIn>
        </ContentContainer>
      </LayoutContainer>
    </section>
  );
}
