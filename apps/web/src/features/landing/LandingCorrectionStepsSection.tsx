'use client';

import { color, radius, text } from '@bud-design/tokens';
import { useRef, useState } from 'react';
import { IconButton } from '@/components/bud/Button/IconButton';
import { Video } from '@/components/bud/Content/Video';
import { ActivityPreviewArrowIcon } from '@/components/bud/Icons';
import { Tabs } from '@/components/bud/Select/Tabs';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { Icon } from '@/components/ui/icon';
import { useAutoPlayFallback } from './useAutoPlayFallback';

// 휴대폰에서만 줄을 바꾼다. 360px보다 좁으면 자연스럽게 흐르게 둔다.
const MobileBreak = () => <br className='max-[22.49rem]:hidden md:hidden' />;

const STEPS = [
  {
    value: 'application',
    label: 'STEP 01',
    title: '지원 정보',
    description: '기업과 직무, JD를 입력하여 맞춤 첨삭을 시작하세요.',
    videoSrc: '/videos/correction1.mp4',
    posterSrc: '/images/correction1-poster.jpg',
  },
  {
    value: 'upload',
    label: 'STEP 02',
    title: '포트폴리오 업로드',
    description: (
      <>
        가지고 있는 PDF 포트폴리오를 업로드하면,
        <br />
        AI 컨설턴트가 문서의 구조와 내용을 빠짐없이 파악하여 <MobileBreak />
        첨삭을 준비해요.
      </>
    ),
    videoSrc: '/videos/correction2.mp4',
    posterSrc: '/images/correction2-poster.jpg',
  },
  {
    value: 'analysis',
    label: 'STEP 03',
    title: '기업 분석',
    description: (
      <>
        AI 컨설턴트가 최신 정보를 반영하여 <MobileBreak />
        지원하는 기업의 심층 분석 자료를 생성해요.
        <br />
        강조할 부분을 정해주시면, 참고하여 첨삭을 진행할게요.
      </>
    ),
    videoSrc: '/videos/correction3.mp4',
    posterSrc: '/images/correction3-poster.jpg',
  },
  {
    value: 'result',
    label: 'STEP 04',
    title: '첨삭 결과',
    description: (
      <>
        총평과 구체적인 개선 방향이 제시된 <MobileBreak />
        지원 맞춤 첨삭 보고서를 받아보세요!
        <br />
        수정 예시를 함께 제공하여, <MobileBreak />
        가이드대로 고치기만 하면 바로 서류가 완성돼요.
      </>
    ),
    videoSrc: '/videos/correction4.mp4',
    posterSrc: '/images/correction4-poster.jpg',
  },
];

function StepArrowButton({
  direction,
  className = '',
  onClick,
}: {
  direction: 'previous' | 'next';
  className?: string;
  onClick: () => void;
}) {
  const isPrevious = direction === 'previous';
  return (
    <IconButton
      size='hug'
      className={`${radius.full} ${className}`}
      aria-label={isPrevious ? '이전 첨삭 단계' : '다음 첨삭 단계'}
      icon={
        <span
          className={`grid size-[1.75rem] place-items-center border border-[#f2f2f2] bg-[linear-gradient(135deg,#ffffffd9,#f2f2f299)] text-(--bud-color-icon-primary) shadow-[0_2px_4px_var(--bud-shadow-color-overlay)] md:size-[2.75rem] ${radius.full}`}
        >
          <Icon
            svg={<ActivityPreviewArrowIcon />}
            className={`h-[0.875rem] w-[0.4375rem] md:h-[1.375rem] md:w-[0.625rem] ${isPrevious ? '-scale-x-100' : ''}`}
          />
        </span>
      }
      onClick={onClick}
    />
  );
}

/** 첨삭 진행 단계. 탭, 화살표, 좌우 스크롤로 단계를 옮긴다. */
export function LandingCorrectionStepsSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const { showPlaybackControl, onAutoPlayBlocked } = useAutoPlayFallback();
  const trackRef = useRef<HTMLDivElement>(null);
  // 탭이나 화살표로 옮기는 동안, 지나가는 단계가 선택되지 않게 목표 단계를 기억한다.
  const targetIndexRef = useRef<number | null>(null);

  const moveTo = (index: number) => {
    setActiveIndex(index);
    const track = trackRef.current;
    if (!track) return;
    targetIndexRef.current = index;
    const isMotionReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    track.scrollTo({
      left: index * track.clientWidth,
      behavior: isMotionReduced ? 'auto' : 'smooth',
    });
  };

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const target = targetIndexRef.current;
    if (target !== null) {
      if (Math.abs(track.scrollLeft - target * track.clientWidth) > 1) return;
      targetIndexRef.current = null;
    }
    setActiveIndex(Math.round(track.scrollLeft / track.clientWidth));
  };

  // 사용자가 직접 스크롤하면 목표 단계를 지운다.
  const clearTarget = () => {
    targetIndexRef.current = null;
  };

  const previousArrow = (className?: string) =>
    activeIndex > 0 && (
      <StepArrowButton
        direction='previous'
        className={className}
        onClick={() => moveTo(activeIndex - 1)}
      />
    );
  const nextArrow = (className?: string) =>
    activeIndex < STEPS.length - 1 && (
      <StepArrowButton
        direction='next'
        className={className}
        onClick={() => moveTo(activeIndex + 1)}
      />
    );

  return (
    <section className='relative isolate overflow-clip py-[2rem] md:pt-[6.875rem] md:pb-[7.5rem]'>
      <div
        aria-hidden='true'
        className='absolute inset-x-0 top-[12.5rem] -z-10 h-[13.5rem] bg-[linear-gradient(#ffffff00,#c4ccff_50%,#ffffff00)] opacity-80 blur-[3.125rem] md:hidden'
      />
      <LayoutContainer>
        <div className='mx-auto flex flex-col max-md:max-w-[20.5rem]'>
          <h3
            className={`text-center md:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) ${color.text.secondary} ${text.caption.caption1.bold}`}
          >
            How It Works
          </h3>
          {/* 단계 내용은 탭 밖에서 함께 보여주므로 빈 탭 패널은 숨긴다. */}
          <Tabs
            appearance='underline'
            aria-label='첨삭 단계'
            className='-mx-[1rem] mt-[0.75rem] md:mx-auto md:mt-[2.5rem] md:w-full md:max-w-[66rem] [&>[role=tabpanel]]:hidden'
            items={STEPS.map(({ value, label, title }) => ({
              value,
              label,
              title,
              panel: null,
            }))}
            value={STEPS[activeIndex].value}
            onValueChange={(next) =>
              moveTo(STEPS.findIndex(({ value }) => value === next))
            }
          />

          <div className='mt-[2.5rem] grid min-h-[1.75rem] grid-cols-[1.75rem_minmax(0,1fr)_1.75rem] items-center px-[1.5rem] md:hidden'>
            <div>{previousArrow()}</div>
            <p
              className={`text-center ${color.text.primary} ${text.header.h5}`}
            >
              {STEPS[activeIndex].title}
            </p>
            <div>{nextArrow()}</div>
          </div>

          <div className='relative mt-[2.5rem] md:order-1 md:mx-auto md:mt-[2.25rem] md:w-[min(66rem,100%-8.5rem)]'>
            {previousArrow(
              'absolute top-1/2 -left-[4.25rem] -translate-y-1/2 max-md:hidden',
            )}
            <div
              ref={trackRef}
              role='group'
              aria-label='첨삭 단계별 시연 영상'
              className='flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto'
              onScroll={handleScroll}
              onPointerDown={clearTarget}
              onTouchStart={clearTarget}
              onWheel={clearTarget}
              onKeyDown={clearTarget}
            >
              {STEPS.map(({ value, title, videoSrc, posterSrc }, index) => {
                const isActive = index === activeIndex;
                return (
                  <div key={value} className='w-full shrink-0 snap-start'>
                    <Video
                      src={videoSrc}
                      poster={posterSrc}
                      state={isActive ? undefined : 'paused'}
                      autoPlay={isActive}
                      preload={isActive ? 'metadata' : 'none'}
                      loop
                      aspectRatio='16 / 9'
                      aria-label={`${title} 시연 영상`}
                      showPlaybackControl={isActive && showPlaybackControl}
                      onAutoPlayBlocked={onAutoPlayBlocked}
                    />
                  </div>
                );
              })}
            </div>
            {nextArrow(
              'absolute top-1/2 -right-[4.25rem] -translate-y-1/2 max-md:hidden',
            )}
          </div>

          {/* 설명 길이가 달라도 높이가 변하지 않게 네 단계를 겹쳐 둔다. */}
          <div className='mt-[2.5rem] grid items-start justify-items-center md:mt-[2.25rem] md:items-center'>
            {STEPS.map(({ value, description }, index) => (
              <p
                key={value}
                className={`text-center break-keep [grid-area:1/1] md:text-(length:--bud-typography-body-body1-regular-size)/(--bud-typography-body-body1-regular-line-height) ${index === activeIndex ? '' : 'invisible'} ${text.caption.caption1.regular}`}
              >
                {description}
              </p>
            ))}
          </div>
        </div>
      </LayoutContainer>
    </section>
  );
}
