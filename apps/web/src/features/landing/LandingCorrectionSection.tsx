import { color, radius, text, vars } from '@bud-design/tokens';
import { Card } from '@/components/bud/Card/Card';
import {
  AnalyzeIcon,
  CheckIcon,
  ChecklistIcon,
  TargetIcon,
} from '@/components/bud/Icons';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { Icon } from '@/components/ui/icon';
import { LandingFadeIn } from './LandingFadeIn';
import { LandingIntroduction } from './LandingIntroduction';

const POINTS = [
  {
    title: ['지원 직무 &', 'JD에 적합한 Fit 발굴'],
    PointIcon: TargetIcon,
  },
  {
    title: ['명확한 가이드라인으로', '빠른 포트폴리오 개선 가능'],
    PointIcon: ChecklistIcon,
  },
  {
    title: ['심층 기업 분석 정보 제공', '및 맞춤 첨삭'],
    PointIcon: AnalyzeIcon,
  },
];

const BUBBLE = `border ${color.border.divider} ${color.bg.default} ${radius.full} shadow-(--bud-shadow-chat-card)`;
const WORRY = `break-keep md:text-(length:--bud-typography-body-body1-regular-size)/(--bud-typography-body-body1-regular-line-height) ${text.body.body2.regular}`;
const WORRY_EMPHASIS = 'md:text-(length:--bud-typography-header-h4-size)';

export function LandingCorrectionSection() {
  return (
    <section
      id='correction-introduction'
      className='relative isolate overflow-clip pt-[3.75rem] pb-[4.25rem] md:scroll-mt-[5rem] md:pt-[10rem] md:pb-[6.875rem]'
    >
      <div
        aria-hidden='true'
        className='absolute inset-x-0 top-[26.75rem] -z-10 h-[36.3125rem] bg-[linear-gradient(#ffffff00,#c4ccff_50%,#ffffff00)] opacity-50 blur-[3.125rem] md:top-0 md:h-full md:bg-[linear-gradient(#ffffff00_20%,#c4ccff_52%,#ffffff66_80%)]'
      />
      <LayoutContainer>
        <ContentContainer className='max-md:max-w-[20.5rem]'>
          <LandingIntroduction
            label='포트폴리오 첨삭'
            title={'매번 새로 쓰는 부담 없이,\n공고마다 빠르게, 맞춤 전략으로'}
            action='첨삭 의뢰하기'
            href='/correction/new'
          />

          {/* 모바일에서는 말풍선의 한쪽 끝이 화면 밖으로 나간다. 화면이 넓어져도 글은 제자리에 두고 말풍선만 화면 끝까지 늘린다. */}
          <div className='relative mt-[6.25rem] flex flex-col gap-[2.25rem] md:mt-[8.75rem] md:gap-[3.25rem]'>
            <div
              aria-hidden='true'
              className={`absolute top-[4.875rem] right-[calc(100%-4.375rem)] left-[calc(50%-50vw-2rem)] -z-20 h-[2.625rem] blur-[4px] md:top-[8.875rem] md:right-auto md:left-[6%] md:h-[5.4375rem] md:w-[23.625rem] ${BUBBLE}`}
            />
            <div
              aria-hidden='true'
              className={`absolute top-[8.25rem] right-[calc(50%-50vw-2.9375rem)] left-[10.25rem] -z-20 h-[5.1875rem] blur-[3px] md:top-[14.3125rem] md:right-auto md:left-[44.7%] md:h-[7.375rem] md:w-[40.5rem] ${BUBBLE}`}
            />
            <p
              className={`mr-[calc(50%-50vw-4.4375rem)] ml-[min(2.375rem,100%-18.125rem)] py-[1.4375rem] pr-[calc(50vw-50%+4.625rem)] text-right md:mr-0 md:ml-[11.5%] md:self-start md:py-[1.9375rem] md:pr-[3.25rem] md:pl-[5rem] md:text-left ${WORRY} ${BUBBLE}`}
            >
              특정 직무에 적합한 활동을 주로 했는데,
              <br />
              막상 취업 시장에 나와보니 <br className='md:hidden' />
              <strong className={WORRY_EMPHASIS}>
                다른 직무도 지원할 수밖에 없어요.
              </strong>
            </p>
            <p
              className={`mr-[min(1.625rem,100%-18.875rem)] ml-[calc(50%-50vw-5.375rem)] py-[1.4375rem] pl-[calc(50vw-50%+5.5625rem)] md:mr-[3%] md:ml-0 md:self-end md:px-[5rem] md:py-[1.9375rem] ${WORRY} ${BUBBLE}`}
            >
              포트폴리오 하나로 여러 직무와 기업에 <br className='md:hidden' />
              지원하니 경쟁력이 떨어지지만,
              <br />
              공고마다 새로 포트폴리오를 쓰기에는 <br className='md:hidden' />
              <strong className={WORRY_EMPHASIS}>
                시간이 너무 오래 걸려요.
              </strong>
            </p>
          </div>

          <div
            aria-hidden='true'
            className='mt-[2.5rem] flex flex-col items-center gap-[0.25rem] *:rounded-full *:bg-white *:blur-[3px] md:mt-[7.6875rem] md:gap-[0.5rem]'
          >
            <div className='h-[0.9375rem] w-[11.75rem] opacity-50 md:h-[1.375rem] md:w-[17.625rem] md:opacity-30' />
            <div className='h-[0.75rem] w-[8rem] opacity-60 md:h-[1.125rem] md:w-[12rem] md:opacity-50' />
            <div className='h-[0.5rem] w-[5rem] opacity-75 md:h-[0.6875rem] md:w-[7.5625rem] md:opacity-70' />
            <div className='h-[0.25rem] w-[3rem] opacity-90 md:h-[0.375rem] md:w-[4.75rem]' />
          </div>

          <LandingFadeIn className='mx-auto mt-[3.75rem] max-w-[46.25rem] md:mt-[4.125rem]'>
            <h3
              className={`text-center md:text-(length:--bud-typography-header-h1-size)/(--bud-typography-header-h1-line-height) ${text.header.h4}`}
            >
              AI 컨설턴트가 제공하는
              <br />
              지원 상황에 최적화된 <br className='md:hidden' />
              첨삭 보고서로 해결하세요.
            </h3>
            <ul className='mt-[2.5rem] flex flex-col gap-[1.5rem] md:mt-[3rem]'>
              {POINTS.map(({ title, PointIcon }, index) => (
                <li key={title[0]}>
                  <Card
                    surface='inset'
                    className='[&>div]:shadow-[inset_2px_4px_12px_var(--bud-shadow-color-overlay)]'
                  >
                    <div className='flex items-center justify-between gap-[1rem] px-[1.75rem] py-[2rem] md:px-[2.5rem] md:py-[1.75rem]'>
                      <div>
                        <p
                          className={`flex items-center gap-[0.5rem] md:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) ${color.text.unactive} ${text.body.body2.bold}`}
                        >
                          <span className='grid size-[1.5rem] place-items-center md:size-[1.75rem]'>
                            <span
                              className={`grid size-[75%] place-items-center ${color.bg.primary} ${radius['2xs']}`}
                            >
                              <Icon
                                svg={<CheckIcon />}
                                color={vars.color.icon.inverse}
                                className='size-[78%]'
                              />
                            </span>
                          </span>
                          POINT {index + 1}.
                        </p>
                        <h4
                          className={`mt-[0.75rem] break-keep md:text-(length:--bud-typography-header-h3-size)/(--bud-typography-header-h3-line-height) ${color.text.primary} ${text.header.h5}`}
                        >
                          {title[0]} <br className='md:hidden' />
                          {title[1]}
                        </h4>
                      </div>
                      <Icon
                        svg={<PointIcon />}
                        className='size-[3.75rem] md:size-[5.9375rem]'
                      />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </LandingFadeIn>
        </ContentContainer>
      </LayoutContainer>
    </section>
  );
}
