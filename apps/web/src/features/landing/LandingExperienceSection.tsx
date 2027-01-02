import { color, radius, text } from '@bud-design/tokens';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { Card } from '@/components/bud/Card/Card';
import { Video } from '@/components/bud/Content/Video';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { LandingFadeIn } from './LandingFadeIn';
import { LandingIntroduction } from './LandingIntroduction';
import { useAutoPlayFallback } from './useAutoPlayFallback';

const SOLUTIONS = [
  {
    problem: '지원 서류에 쓸 내용이 없어요.',
    solution: '경험 정리를 해두면,\n어떤 서류든 문제 없어요!',
    angle: '',
    hasTwoLines: false,
  },
  {
    problem: '경험 정리하는 방법을 모르겠어요.',
    solution: '카테고리별 템플릿으로\n체계적으로 정리하세요!',
    angle: 'md:[--angle:162deg]',
    hasTwoLines: true,
  },
  {
    problem: '정리하는 시간이 너무 오래 걸려요.',
    solution: (
      <>
        AI 에이전트가 활동 자료와 <br className='max-xl:hidden' />
        지원 서류를
        <br className='max-[22.49rem]:hidden md:hidden' /> 바탕으로{' '}
        <br className='max-xl:hidden' />
        경험을 정리해줘요!
      </>
    ),
    angle: 'md:[--angle:-64deg]',
    hasTwoLines: true,
  },
];

/** 고민과 해결 방법을 잇는 선. 끝에 점이 있다. */
function SolutionLine({ className }: { className: string }) {
  return (
    <span
      aria-hidden='true'
      className={`absolute top-full z-10 h-[1.6875rem] w-[0.125rem] -translate-x-1/2 bg-(--bud-color-border-divider) after:absolute after:bottom-0 after:left-1/2 after:size-[0.625rem] after:-translate-x-1/2 after:rounded-full after:bg-(--bud-color-border-divider) md:h-[1.9375rem] ${className}`}
    />
  );
}

function ExperienceFeature({
  title,
  description,
  className = '',
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article
      className={`bg-linear-to-b from-[#ccdbff]/30 to-[#f6f8ff]/30 p-[0.75rem] shadow-[inset_0_2px_4px_rgb(0_0_0/3%),0_4px_8px_rgb(0_0_0/3%)] max-md:rounded-(--bud-radius-xl) md:p-[1.25rem] ${radius['2xl']} ${className}`}
    >
      <div className='px-[0.5rem] pt-[0.5rem] break-keep md:px-[1rem]'>
        <h3
          className={`md:text-(length:--bud-typography-header-h2-size)/(--bud-typography-header-h2-line-height) ${color.text.primary} ${text.header.h5}`}
        >
          {title}
        </h3>
        <p
          className={`mt-[0.25rem] md:mt-[0.5rem] md:text-(length:--bud-typography-body-body1-regular-size)/(--bud-typography-body-body1-regular-line-height) ${color.text.secondary} ${text.caption.caption1.regular}`}
        >
          {description}
        </p>
      </div>
      <div className='mt-[1.25rem] md:mt-[1.75rem]'>{children}</div>
    </article>
  );
}

function ExperienceVideo({
  src,
  poster,
  label,
}: {
  src: string;
  poster?: string;
  label: string;
}) {
  const autoPlayFallback = useAutoPlayFallback();

  return (
    <Video
      src={src}
      poster={poster}
      frame='rounded'
      autoPlay
      loop
      aspectRatio='16 / 9'
      aria-label={label}
      {...autoPlayFallback}
    />
  );
}

export function LandingExperienceSection() {
  return (
    <section
      id='experience-introduction'
      className='bg-[#e6e9ff]/30 py-[3.75rem] md:scroll-mt-[5rem] md:py-[10rem]'
    >
      <LayoutContainer>
        <ContentContainer className='max-md:max-w-[20.5rem]'>
          <LandingIntroduction
            label='경험 정리'
            title={'흩어진 경험의 기록을 모아\n취업 준비의 핵심 자산으로'}
            action='경험 정리하기'
            href='/experience'
          />

          <LandingFadeIn className='mt-[3.75rem] grid gap-[3.75rem] md:mt-[4.5rem] md:grid-cols-3 md:gap-[1.25rem] xl:gap-[2.625rem]'>
            {SOLUTIONS.map(
              ({ problem, solution, angle, hasTwoLines }, index) => (
                <div key={problem} className='flex flex-col'>
                  <div className='relative'>
                    <Card
                      surface='elevated'
                      className='[&>div]:shadow-(--bud-shadow-chat-card)'
                    >
                      <p
                        className={`flex min-h-[3.5rem] items-center justify-center px-[1rem] text-center break-keep md:min-h-[5.5rem] lg:text-(length:--bud-typography-body-body1-regular-size)/(--bud-typography-body-body1-regular-line-height) ${text.body.body2.regular}`}
                      >
                        {problem}
                      </p>
                    </Card>
                    <SolutionLine
                      className={
                        hasTwoLines
                          ? 'left-1/2 md:left-[2.3125rem]'
                          : 'left-1/2'
                      }
                    />
                    {hasTwoLines && (
                      <SolutionLine className='right-[2.1875rem] max-md:hidden' />
                    )}
                  </div>
                  <div
                    className={`mt-[1rem] flex min-h-[9.6875rem] grow flex-col items-start justify-between bg-[linear-gradient(var(--angle),#ccdbffe6,#f6f8ffe6)] px-[1.5rem] py-[1.25rem] shadow-(--bud-shadow-chat-card) [--angle:45deg] max-md:rounded-(--bud-radius-xl) md:mt-[1.25rem] md:min-h-[19.25rem] md:px-[1.25rem] md:pt-[1.75rem] md:pb-[2.5rem] lg:px-[2rem] ${angle} ${radius['2xl']}`}
                  >
                    <span
                      className={`px-[0.625rem] py-[0.25rem] ${color.bg.secondary} ${color.text.primary} ${radius.full} ${text.caption.caption1.regular}`}
                    >
                      Solution 0{index + 1}
                    </span>
                    <p
                      className={`break-keep whitespace-pre-line xl:text-(length:--bud-typography-header-h3-size)/(--bud-typography-header-h3-line-height) ${text.header.h5}`}
                    >
                      {solution}
                    </p>
                  </div>
                </div>
              ),
            )}
          </LandingFadeIn>

          <LandingFadeIn className='mt-[7.5rem] grid gap-[1.25rem] md:mt-[10rem] md:grid-cols-2 md:gap-x-[1.5rem] md:gap-y-[2.5rem]'>
            <ExperienceFeature
              title='템플릿을 활용해 체계적으로'
              description={
                <>
                  준비된 템플릿을 통해, <br className='md:hidden' />
                  누구나 체계적으로 정리할 수 있어요.
                </>
              }
            >
              <ExperienceVideo
                src='/videos/experience_template.mp4'
                poster='/images/experience-template-poster.jpg'
                label='경험 정리 템플릿 시연 영상'
              />
            </ExperienceFeature>
            <ExperienceFeature
              title='AI 에이전트와 쉽고, 빠르게'
              description='AI 에이전트가 자료를 분석하여 경험을 정리해줘요.'
            >
              <Image
                src='/images/experience_agent.svg'
                alt='AI 에이전트가 경험을 정리하고 결과를 알려주는 화면 예시'
                width={1400}
                height={1040}
                className={`aspect-video w-full object-cover ${radius.lg}`}
              />
            </ExperienceFeature>
            <ExperienceFeature
              className='md:col-span-2'
              title={
                <>
                  나의 경험을 구조적으로 볼 수 있는 <br className='md:hidden' />
                  두 가지 뷰
                </>
              }
              description={
                <>
                  맵 뷰로 경험의 구조를 한눈에 파악하고,{' '}
                  <br className='md:hidden' />
                  리스트 뷰로 경험을 깊이 있게 정리해요.
                </>
              }
            >
              <div className='grid gap-[0.75rem] md:grid-cols-2 md:gap-[1.75rem]'>
                <ExperienceVideo
                  src='/videos/experience_map.mp4'
                  label='경험 정리 맵 뷰 시연 영상'
                />
                <ExperienceVideo
                  src='/videos/experience_list.mp4'
                  label='경험 정리 리스트 뷰 시연 영상'
                />
              </div>
            </ExperienceFeature>
          </LandingFadeIn>
        </ContentContainer>
      </LayoutContainer>
    </section>
  );
}
