'use client';

import Image from 'next/image';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityPreviewArrowIcon } from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { Video } from '@/components/bud/Content/Video';
import { Tabs } from '@/components/bud/Select/Tabs';
import * as styles from './VideoExamples.css';

const EXPERIENCE_TEMPLATE_VIDEO_SRC = '/videos/experience_template.mp4';
const EXPERIENCE_TEMPLATE_POSTER_SRC = '/images/experience-template-poster.jpg';
const EXPERIENCE_MAP_VIDEO_SRC = '/videos/experience_map.mp4';
const EXPERIENCE_LIST_VIDEO_SRC = '/videos/experience_list.mp4';
const EXPERIENCE_AGENT_IMAGE_SRC = '/images/experience_agent.svg';

const RECOMMENDATION_INTRO_VIDEO_SRC = '/videos/recommendation-intro.mp4';
const RECOMMENDATION_INTRO_GIF_SRC = '/images/recommendation-intro.gif';

const HOW_IT_WORKS_STEPS = [
  {
    value: 'step-1',
    label: 'STEP 01',
    title: '지원 정보',
    description: '기업과 직무, JD를 입력하여 맞춤 첨삭을 시작하세요.',
    videoSrc: '/videos/correction1.mp4',
    posterSrc: '/images/correction1-poster.jpg',
  },
  {
    value: 'step-2',
    label: 'STEP 02',
    title: '포트폴리오 업로드',
    description:
      '가지고 있는 PDF 포트폴리오를 업로드하면, AI 컨설턴트가 문서의 구조와 내용을 빠짐없이 파악하여 첨삭을 준비해요.',
    videoSrc: '/videos/correction2.mp4',
    posterSrc: '/images/correction2-poster.jpg',
  },
  {
    value: 'step-3',
    label: 'STEP 03',
    title: '기업 분석',
    description:
      'AI 컨설턴트가 최신 정보를 반영하여 지원하는 기업의 심층 분석 자료를 생성해요. 강조할 부분을 정해주시면, 참고하여 첨삭을 진행할게요.',
    videoSrc: '/videos/correction3.mp4',
    posterSrc: '/images/correction3-poster.jpg',
  },
  {
    value: 'step-4',
    label: 'STEP 04',
    title: '첨삭 결과',
    description:
      '총평과 구체적인 개선 방향이 제시된 지원 맞춤 첨삭 보고서를 받아보세요! 수정 예시를 함께 제공하여, 가이드대로 고치기만 하면 바로 서류가 완성돼요.',
    videoSrc: '/videos/correction4.mp4',
    posterSrc: '/images/correction4-poster.jpg',
  },
] as const;

type HowItWorksStepValue = (typeof HOW_IT_WORKS_STEPS)[number]['value'];

function ExampleSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col gap-[1rem] border p-[1.25rem] ${radius.md} ${color.border.divider} ${color.bg.default}`}
    >
      <div className='flex flex-col gap-[0.25rem]'>
        <h4 className={text.body.body2.semibold}>{title}</h4>
        {description && (
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

/** 미구현 공용 컴포넌트 자리를 표시하는 임시 플레이스홀더 */
function UnbuiltComponentSlot({
  name,
  note,
  flush = false,
  children,
}: {
  name: string;
  note: string;
  flush?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-[0.75rem] border border-dashed ${flush ? 'w-fit max-w-full p-0' : 'p-[1rem]'} ${radius.md} ${color.border.placeholder} ${color.bg.default}`}
    >
      <div
        className={`flex flex-wrap items-center gap-[0.5rem] ${flush ? 'px-[1rem] pt-[0.75rem]' : ''}`}
      >
        <span
          className={`${text.caption.caption1.bold} ${color.text.secondary}`}
        >
          [{name}]
        </span>
        <span
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {note}
        </span>
      </div>
      {children}
    </div>
  );
}

/** Figma 14973:1062 페이지 이동 화살표 (PC 44×44 · 모바일 28×28) */
function HowItWorksArrowButton({
  direction,
  variant,
  onClick,
}: {
  direction: 'previous' | 'next';
  variant: 'desktop' | 'mobile';
  onClick: () => void;
}) {
  return (
    <IconButton
      size='hug'
      className={styles.hiwArrowButton}
      aria-label={
        direction === 'previous' ? '이전 첨삭 단계' : '다음 첨삭 단계'
      }
      icon={
        <span
          className={`${styles.hiwArrowCircle[variant]} ${
            direction === 'previous' ? styles.hiwArrowPrev : ''
          }`}
        >
          <ActivityPreviewArrowIcon aria-hidden='true' focusable={false} />
        </span>
      }
      onClick={onClick}
    />
  );
}

function HowItWorksInteractive({ variant }: { variant: 'desktop' | 'mobile' }) {
  const [stepValue, setStepValue] = useState<HowItWorksStepValue>('step-1');
  const trackRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);

  const activeIndex = HOW_IT_WORKS_STEPS.findIndex(
    (s) => s.value === stepValue,
  );
  const activeStep = HOW_IT_WORKS_STEPS[activeIndex] ?? HOW_IT_WORKS_STEPS[0];

  const moveToStep = (nextIndex: number) => {
    const clamped = Math.max(
      0,
      Math.min(HOW_IT_WORKS_STEPS.length - 1, nextIndex),
    );
    const next = HOW_IT_WORKS_STEPS[clamped];
    if (!next) return;
    setStepValue(next.value);

    const track = trackRef.current;
    if (track) {
      syncingScrollRef.current = true;
      track.scrollTo({
        left: clamped * track.clientWidth,
        behavior: 'smooth',
      });
      window.setTimeout(() => {
        syncingScrollRef.current = false;
      }, 360);
    }
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const handleScroll = () => {
      if (syncingScrollRef.current || track.clientWidth === 0) return;
      const index = Math.round(track.scrollLeft / track.clientWidth);
      const matched = HOW_IT_WORKS_STEPS[index];
      if (matched && matched.value !== stepValue) {
        setStepValue(matched.value);
      }
    };

    track.addEventListener('scroll', handleScroll, { passive: true });
    return () => track.removeEventListener('scroll', handleScroll);
  }, [stepValue]);

  const mediaTrack = (
    <div
      ref={trackRef}
      className={`flex w-full overflow-x-auto ${styles.hiwTrack}`}
      aria-label='첨삭 단계별 시연 영상 목록'
    >
      {HOW_IT_WORKS_STEPS.map((step) => {
        const isActive = step.value === stepValue;
        return (
          <div
            key={step.value}
            className={`w-full shrink-0 ${styles.hiwSlide}`}
          >
            <Video
              src={step.videoSrc}
              poster={step.posterSrc}
              frame='plain'
              fit='cover'
              state={isActive ? undefined : 'paused'}
              autoPlay={isActive}
              preload={isActive ? 'metadata' : 'none'}
              muted
              loop
              playsInline
              aspectRatio='16 / 9'
              aria-label={`${step.label} ${step.title} 시연 영상`}
            />
          </div>
        );
      })}
    </div>
  );

  if (variant === 'mobile') {
    // Figma 14973:1234: 카드 360px(22.5rem), 좌우 여백 16px(1rem) → 영상 328px(20.5rem)
    return (
      <div
        data-hiw-mobile-card=''
        className={`flex w-[22.5rem] shrink-0 flex-col items-center px-[1rem] py-[1.5rem] ${radius.md} ${color.bg.default}`}
      >
        <p
          className={`mb-[1rem] text-center ${text.caption.caption1.bold} ${color.text.secondary}`}
        >
          How It Works
        </p>
        <div className='w-full'>
          <Tabs
            appearance='underline'
            aria-label='모바일 첨삭 진행 단계'
            value={stepValue}
            onValueChange={(nextValue) => {
              const nextIndex = HOW_IT_WORKS_STEPS.findIndex(
                (s) => s.value === nextValue,
              );
              moveToStep(nextIndex);
            }}
            items={HOW_IT_WORKS_STEPS.map((step) => ({
              value: step.value,
              label: step.label,
              panel: null,
            }))}
          />
        </div>

        <div className='my-[1.25rem] grid w-full grid-cols-[1.75rem_minmax(0,1fr)_1.75rem] items-center gap-[0.75rem]'>
          <div className='flex items-center justify-center'>
            {activeIndex > 0 && (
              <HowItWorksArrowButton
                direction='previous'
                variant='mobile'
                onClick={() => moveToStep(activeIndex - 1)}
              />
            )}
          </div>
          <h5
            className={`text-center ${text.header.h5} ${color.text.selected}`}
          >
            {activeStep.title}
          </h5>
          <div className='flex items-center justify-center'>
            {activeIndex < HOW_IT_WORKS_STEPS.length - 1 && (
              <HowItWorksArrowButton
                direction='next'
                variant='mobile'
                onClick={() => moveToStep(activeIndex + 1)}
              />
            )}
          </div>
        </div>

        {mediaTrack}

        <p
          className={`mt-[1.25rem] flex min-h-[3.25rem] items-center justify-center text-center break-keep ${text.caption.caption1.regular} ${color.text.default}`}
        >
          {activeStep.description}
        </p>
      </div>
    );
  }

  return (
    <div className='mx-auto flex w-full max-w-[66rem] flex-col items-center'>
      <p
        className={`mb-[2rem] text-center ${text.header.h4} ${color.text.secondary}`}
      >
        How It Works
      </p>
      <div className='w-full'>
        <Tabs
          appearance='underline'
          aria-label='PC 첨삭 진행 단계'
          value={stepValue}
          onValueChange={(nextValue) => {
            const nextIndex = HOW_IT_WORKS_STEPS.findIndex(
              (s) => s.value === nextValue,
            );
            moveToStep(nextIndex);
          }}
          items={HOW_IT_WORKS_STEPS.map((step) => ({
            value: step.value,
            label: step.label,
            title: step.title,
            panel: null,
          }))}
        />
      </div>

      <p
        className={`my-[2.5rem] flex min-h-[3.375rem] max-w-[37.5rem] items-center justify-center text-center break-keep ${text.body.body1.regular} ${color.text.default}`}
      >
        {activeStep.description}
      </p>

      <div className='grid w-full grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-[1.25rem]'>
        <div className='flex items-center justify-center'>
          {activeIndex > 0 && (
            <HowItWorksArrowButton
              direction='previous'
              variant='desktop'
              onClick={() => moveToStep(activeIndex - 1)}
            />
          )}
        </div>
        {mediaTrack}
        <div className='flex items-center justify-center'>
          {activeIndex < HOW_IT_WORKS_STEPS.length - 1 && (
            <HowItWorksArrowButton
              direction='next'
              variant='desktop'
              onClick={() => moveToStep(activeIndex + 1)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function VideoExamples() {
  const [forceGifFallback, setForceGifFallback] = useState(false);
  const [isControlPlaying, setIsControlPlaying] = useState(false);

  return (
    <div className='flex min-w-0 flex-col gap-[1.5rem]'>
      {/* 1. 랜딩 경험 정리 기능 소개 (14973:439, 14974:642) */}
      <ExampleSection
        title='랜딩 경험 정리 기능 소개 (Plain · Cover + 에이전트 정적 이미지)'
        description='템플릿 소개는 시연 영상, 에이전트는 정적 이미지입니다. PC(header/h2 · body1/regular · 간격 28px)와 모바일 360px(header/h5 · caption1/regular · 간격 20px) 시안을 각각 확인합니다.'
      >
        <div className='flex min-w-0 flex-col gap-[1.25rem]'>
          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              PC
            </span>
            <div className='grid min-w-0 grid-cols-1 gap-[1.5rem] md:grid-cols-2'>
              {/* TODO: 공통 Card / FeatureMedia 컴포넌트가 준비되면 템플릿 기능 소개 카드 표면을 교체한다. */}
              <UnbuiltComponentSlot
                name='Card / FeatureMedia'
                note='템플릿 카드 표면 (미구현 — Card 카테고리 구축 후 교체)'
              >
                <div className='flex min-w-0 flex-col gap-[1.75rem]'>
                  <div className='flex flex-col gap-[0.5rem]'>
                    <h5 className={`${text.header.h2} ${color.text.selected}`}>
                      템플릿을 활용해 체계적으로
                    </h5>
                    <p
                      className={`${text.body.body1.regular} ${color.text.default}`}
                    >
                      준비된 템플릿을 통해, 누구나 체계적으로 정리할 수 있어요.
                    </p>
                  </div>
                  <div className={`overflow-hidden ${radius.lg}`}>
                    <Video
                      src={EXPERIENCE_TEMPLATE_VIDEO_SRC}
                      poster={EXPERIENCE_TEMPLATE_POSTER_SRC}
                      frame='plain'
                      fit='cover'
                      autoPlay
                      muted
                      loop
                      playsInline
                      aspectRatio='16 / 9'
                      aria-label='PC 경험 정리 템플릿 시연 영상'
                    />
                  </div>
                </div>
              </UnbuiltComponentSlot>

              {/* TODO: 공통 Card / FeatureMedia 컴포넌트가 준비되면 AI 에이전트 카드 표면을 교체한다. */}
              <UnbuiltComponentSlot
                name='Card / FeatureMedia'
                note='AI 에이전트 카드 표면 · 정적 이미지 (미구현 — Card 카테고리 구축 후 교체)'
              >
                <div className='flex min-w-0 flex-col gap-[1.75rem]'>
                  <div className='flex flex-col gap-[0.5rem]'>
                    <h5 className={`${text.header.h2} ${color.text.selected}`}>
                      AI 에이전트와 쉽고, 빠르게
                    </h5>
                    <p
                      className={`${text.body.body1.regular} ${color.text.default}`}
                    >
                      AI 에이전트가 자료를 분석하여 경험을 정리해줘요.
                    </p>
                  </div>
                  <div className={`aspect-video overflow-hidden ${radius.lg}`}>
                    <Image
                      src={EXPERIENCE_AGENT_IMAGE_SRC}
                      alt=''
                      width={1400}
                      height={1040}
                      className='h-full w-full object-cover'
                    />
                  </div>
                </div>
              </UnbuiltComponentSlot>
            </div>
          </div>

          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              모바일 (360px)
            </span>
            <div className='overflow-x-auto'>
              <div className='flex w-[22.5rem] flex-col gap-[1.25rem]'>
                {/* TODO: 공통 Card / FeatureMedia 컴포넌트가 준비되면 모바일 템플릿 카드 표면을 교체한다. */}
                <UnbuiltComponentSlot
                  name='Card / FeatureMedia'
                  note='모바일 템플릿 카드 표면 (미구현)'
                >
                  <div className='flex min-w-0 flex-col gap-[1.25rem]'>
                    <div className='flex flex-col gap-[0.5rem]'>
                      <h5
                        className={`whitespace-pre-line ${text.header.h5} ${color.text.selected}`}
                      >
                        템플릿을 활용해 체계적으로
                      </h5>
                      <p
                        className={`whitespace-pre-line ${text.caption.caption1.regular} ${color.text.default}`}
                      >
                        {
                          '준비된 템플릿을 통해, 누구나\n체계적으로 정리할 수 있어요.'
                        }
                      </p>
                    </div>
                    <div className={`overflow-hidden ${radius.lg}`}>
                      <Video
                        src={EXPERIENCE_TEMPLATE_VIDEO_SRC}
                        poster={EXPERIENCE_TEMPLATE_POSTER_SRC}
                        frame='plain'
                        fit='cover'
                        autoPlay
                        muted
                        loop
                        playsInline
                        aspectRatio='304 / 171'
                        aria-label='모바일 경험 정리 템플릿 시연 영상'
                      />
                    </div>
                  </div>
                </UnbuiltComponentSlot>

                {/* TODO: 공통 Card / FeatureMedia 컴포넌트가 준비되면 모바일 AI 에이전트 카드 표면을 교체한다. */}
                <UnbuiltComponentSlot
                  name='Card / FeatureMedia'
                  note='모바일 AI 에이전트 카드 표면 · 정적 이미지 (미구현)'
                >
                  <div className='flex min-w-0 flex-col gap-[1.25rem]'>
                    <div className='flex flex-col gap-[0.5rem]'>
                      <h5
                        className={`whitespace-pre-line ${text.header.h5} ${color.text.selected}`}
                      >
                        AI 에이전트와 쉽고, 빠르게
                      </h5>
                      <p
                        className={`whitespace-pre-line ${text.caption.caption1.regular} ${color.text.default}`}
                      >
                        AI 에이전트가 자료를 분석하여 경험을 정리해줘요.
                      </p>
                    </div>
                    <div
                      className={`aspect-video overflow-hidden ${radius.lg}`}
                    >
                      <Image
                        src={EXPERIENCE_AGENT_IMAGE_SRC}
                        alt=''
                        width={1400}
                        height={1040}
                        className='h-full w-full object-cover'
                      />
                    </div>
                  </div>
                </UnbuiltComponentSlot>
              </div>
            </div>
          </div>
        </div>
      </ExampleSection>

      {/* 2. 랜딩 경험 정리 맵 · 리스트 배치 (14973:683, 14974:642) */}
      <ExampleSection
        title='랜딩 경험 정리 맵 · 리스트 배치 (PC 나란히 · 모바일 쌓기)'
        description='PC에서는 맵·리스트를 2열 나란히(간격 28px), 모바일 360px에서는 맵 다음 리스트 순으로 쌓아(간격 12px) 배치합니다.'
      >
        <div className='flex min-w-0 flex-col gap-[1.25rem]'>
          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              PC
            </span>
            {/* TODO: 공통 Card / FeatureMedia 컴포넌트가 준비되면 두 가지 뷰 카드 표면을 교체한다. */}
            <UnbuiltComponentSlot
              name='Card / FeatureMedia'
              note='두 가지 뷰 카드 표면 (미구현 — Card 카테고리 구축 후 교체)'
            >
              <div className='flex min-w-0 flex-col gap-[1.75rem]'>
                <div className='flex flex-col gap-[0.5rem]'>
                  <h5 className={`${text.header.h2} ${color.text.selected}`}>
                    나의 경험을 구조적으로 볼 수 있는 두 가지 뷰
                  </h5>
                  <p
                    className={`${text.body.body1.regular} ${color.text.default}`}
                  >
                    맵 뷰로 경험의 구조를 한눈에 파악하고, 리스트 뷰로 경험을
                    깊이 있게 정리해요.
                  </p>
                </div>
                <div className='grid grid-cols-1 gap-[1.75rem] md:grid-cols-2'>
                  <div className={`overflow-hidden ${radius.lg}`}>
                    <Video
                      src={EXPERIENCE_MAP_VIDEO_SRC}
                      frame='plain'
                      fit='cover'
                      autoPlay
                      muted
                      loop
                      playsInline
                      aspectRatio='16 / 9'
                      aria-label='PC 경험 정리 맵 뷰 시연 영상'
                    />
                  </div>
                  <div className={`overflow-hidden ${radius.lg}`}>
                    <Video
                      src={EXPERIENCE_LIST_VIDEO_SRC}
                      frame='plain'
                      fit='cover'
                      autoPlay
                      muted
                      loop
                      playsInline
                      aspectRatio='16 / 9'
                      aria-label='PC 경험 정리 리스트 뷰 시연 영상'
                    />
                  </div>
                </div>
              </div>
            </UnbuiltComponentSlot>
          </div>

          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              모바일 (360px)
            </span>
            <div className='overflow-x-auto'>
              <div className='w-[22.5rem]'>
                {/* TODO: 공통 Card / FeatureMedia 컴포넌트가 준비되면 모바일 두 가지 뷰 카드 표면을 교체한다. */}
                <UnbuiltComponentSlot
                  name='Card / FeatureMedia'
                  note='모바일 두 가지 뷰 카드 표면 (미구현)'
                >
                  <div className='flex min-w-0 flex-col gap-[1.25rem]'>
                    <div className='flex flex-col gap-[0.5rem]'>
                      <h5
                        className={`whitespace-pre-line ${text.header.h5} ${color.text.selected}`}
                      >
                        {'나의 경험을 구조적으로 볼 수 있는\n두 가지 뷰'}
                      </h5>
                      <p
                        className={`whitespace-pre-line ${text.caption.caption1.regular} ${color.text.default}`}
                      >
                        {
                          '맵 뷰로 경험의 구조를 한눈에 파악하고,\n리스트 뷰로 경험을 깊이 있게 정리해요.'
                        }
                      </p>
                    </div>
                    <div className='flex flex-col gap-[0.75rem]'>
                      <div className={`overflow-hidden ${radius.lg}`}>
                        <Video
                          src={EXPERIENCE_MAP_VIDEO_SRC}
                          frame='plain'
                          fit='cover'
                          autoPlay
                          muted
                          loop
                          playsInline
                          aspectRatio='16 / 9'
                          aria-label='모바일 경험 정리 맵 뷰 시연 영상'
                        />
                      </div>
                      <div className={`overflow-hidden ${radius.lg}`}>
                        <Video
                          src={EXPERIENCE_LIST_VIDEO_SRC}
                          frame='plain'
                          fit='cover'
                          autoPlay
                          muted
                          loop
                          playsInline
                          aspectRatio='16 / 9'
                          aria-label='모바일 경험 정리 리스트 뷰 시연 영상'
                        />
                      </div>
                    </div>
                  </div>
                </UnbuiltComponentSlot>
              </div>
            </div>
          </div>
        </div>
      </ExampleSection>

      {/* 3. 랜딩 첨삭 How It Works · 단계 조작 · 단계별 영상 재생 (14973:902, 14973:1062, 14973:1234, 14974:668) */}
      <ExampleSection
        title='랜딩 첨삭 How It Works · 단계별 영상 재생 (Plain · Cover · radius.none)'
        description='PC는 영상 좌·우 바깥 중앙에 44×44 원형 화살표(14973:1062), 모바일(카드 360px · 영상 328px)은 단계 제목 좌·우에 28×28 원형 화살표와 제목·미디어·설명 순서를 따릅니다. 현재 단계만 재생하고 비활성 단계는 같은 크기 포스터를 표시합니다.'
      >
        <div className='flex min-w-0 flex-col gap-[1.25rem]'>
          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              PC
            </span>
            {/* TODO: 공통 Card(How It Works 패널) 컴포넌트가 준비되면 바깥 패널 표면을 교체한다. */}
            <UnbuiltComponentSlot
              name='Card'
              note='How It Works PC 패널 표면 (미구현 — Card 카테고리 구축 후 교체)'
            >
              <HowItWorksInteractive variant='desktop' />
            </UnbuiltComponentSlot>
          </div>

          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              모바일 (카드 360px · 영상 328px)
            </span>
            <div className='overflow-x-auto'>
              {/* TODO: 공통 Card(How It Works 모바일 카드) 컴포넌트가 준비되면 바깥 카드 표면을 교체한다. */}
              <UnbuiltComponentSlot
                name='Card'
                note='첨삭 How It Works 모바일 카드 표면 (미구현)'
                flush
              >
                <HowItWorksInteractive variant='mobile' />
              </UnbuiltComponentSlot>
            </div>
          </div>
        </div>
      </ExampleSection>

      {/* 4. 직무 추천 진입 (14974:690) */}
      <ExampleSection
        title='직무 추천 진입 (Plain · Contain · PC/모바일 250×280 동일)'
        description='무음 반복 장식 영상입니다. 로드 실패 또는 자동 재생 거부 시 GIF로 전환합니다.'
      >
        <div className='flex items-center gap-[0.5rem]'>
          <ActionButton
            size='s'
            variant={forceGifFallback ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setForceGifFallback((prev) => !prev)}
          >
            {forceGifFallback
              ? '정상 영상으로 복귀'
              : '로드 실패·거부 GIF 대체 확인'}
          </ActionButton>
        </div>
        <div
          className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
        >
          <span
            className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
          >
            PC · 모바일 (250×280)
          </span>
          <div className='w-[15.625rem]'>
            <Video
              src={RECOMMENDATION_INTRO_VIDEO_SRC}
              frame='plain'
              fit='contain'
              state={forceGifFallback ? 'fallback' : undefined}
              autoPlay
              muted
              loop
              playsInline
              decorative
              fallbackImage={{ src: RECOMMENDATION_INTRO_GIF_SRC, alt: '' }}
              fallbackOnAutoPlayBlocked
              aspectRatio='250 / 280'
            />
          </div>
        </div>
      </ExampleSection>

      {/* 5. 직무 추천 결과의 경험 정리 시연 (14974:718) */}
      <ExampleSection
        title='직무 추천 결과의 경험 정리 시연 (Outlined · Cover)'
        description='PC(746px) · 모바일(328px) 가용 너비를 채우며 프레임 경계는 color.border.button, 아래 CTA는 ActionButton을 조합합니다.'
      >
        <div className='flex min-w-0 flex-col gap-[1.25rem]'>
          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              PC (746px)
            </span>
            <div
              className={`flex w-full max-w-[46.625rem] flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.default}`}
            >
              <div className='flex flex-col gap-[0.25rem]'>
                <p className={text.body.body2.bold}>
                  모든 직무 준비의 시작, 경험 정리!
                </p>
                <p className={text.caption.caption1.regular}>
                  수업, 동아리, 아르바이트 경험도 모두 활용할 수 있어요.
                </p>
              </div>
              <Video
                src={EXPERIENCE_LIST_VIDEO_SRC}
                frame='outlined'
                fit='cover'
                autoPlay
                muted
                loop
                playsInline
                aspectRatio='16 / 9'
                aria-label='PC 직무 추천 결과 경험 정리 시연 영상'
              />
              <ActionButton variant='primary' size='l' width='fill'>
                경험 정리 시작하기
              </ActionButton>
            </div>
          </div>

          <div
            className={`flex min-w-0 flex-col gap-[0.75rem] p-[1rem] ${radius.md} ${color.bg.subtle}`}
          >
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              모바일 (328px)
            </span>
            <div className='overflow-x-auto'>
              <div
                className={`flex w-[20.5rem] shrink-0 flex-col gap-[0.75rem] p-[0.75rem] ${radius.md} ${color.bg.default}`}
              >
                <div className='flex flex-col gap-[0.25rem]'>
                  <p className={text.body.body2.bold}>
                    모든 직무 준비의 시작, 경험 정리!
                  </p>
                  <p className={text.caption.caption1.regular}>
                    수업, 동아리, 아르바이트 경험도 모두 활용할 수 있어요.
                  </p>
                </div>
                <Video
                  src={EXPERIENCE_LIST_VIDEO_SRC}
                  frame='outlined'
                  fit='cover'
                  autoPlay
                  muted
                  loop
                  playsInline
                  aspectRatio='328 / 185'
                  aria-label='모바일 직무 추천 결과 경험 정리 시연 영상'
                />
                <ActionButton variant='primary' size='l' width='fill'>
                  경험정리 시작하기
                </ActionButton>
              </div>
            </div>
          </div>
        </div>
      </ExampleSection>

      {/* 6. 소스 없음 · 재생 실패 (14974:889) */}
      <ExampleSection
        title='소스 없음 · 재생 실패 (No source · Fallback · PC/모바일 동일)'
        description='대체 이미지가 없을 때 color.bg.skeleton 위에 body2.semibold 문구를 내부 여백 spacing.md로 중앙 정렬합니다.'
      >
        <div className='grid grid-cols-1 gap-[1rem] sm:grid-cols-2'>
          <div className='flex flex-col gap-[0.5rem]'>
            <span className={text.caption.caption1.semibold}>No source</span>
            <Video
              frame='outlined'
              aspectRatio='360 / 203'
              aria-label='영상을 불러오지 못했어요.'
            />
          </div>
          <div className='flex flex-col gap-[0.5rem]'>
            <span className={text.caption.caption1.semibold}>Fallback</span>
            <Video
              src={EXPERIENCE_LIST_VIDEO_SRC}
              frame='outlined'
              state='fallback'
              aspectRatio='360 / 203'
              aria-label='영상을 불러오지 못했어요.'
            />
          </div>
        </div>
      </ExampleSection>

      {/* 7. 모션 줄이기 · 사용자 조작 (14974:905) */}
      <ExampleSection
        title='모션 줄이기 · 사용자 조작 (정지 이미지 · 재생 조작)'
        description='정지 이미지(staticImage · poster)와 40×40 원형 재생·일시정지 버튼은 영상 중앙에 배치합니다. 모션 줄이기(prefers-reduced-motion: reduce)에서는 정지 이미지가 먼저 표시되고, 클릭 시 재생·일시정지를 전환합니다.'
      >
        <div className='flex flex-col gap-[0.5rem]'>
          <span
            className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
          >
            현재 상태: {isControlPlaying ? 'Playing' : 'Paused'}
          </span>
          <div className='max-w-[36rem]'>
            <Video
              src={EXPERIENCE_TEMPLATE_VIDEO_SRC}
              poster={EXPERIENCE_TEMPLATE_POSTER_SRC}
              staticImage={EXPERIENCE_TEMPLATE_POSTER_SRC}
              staticImageAlt='경험 정리 템플릿 시연 정지 이미지'
              frame='rounded'
              fit='cover'
              showPlaybackControl
              autoPlay
              loop
              muted
              playsInline
              aspectRatio='16 / 9'
              aria-label='재생·일시정지 조작 테스트 시연 영상'
              onPlayingChange={setIsControlPlaying}
            />
          </div>
        </div>
      </ExampleSection>
    </div>
  );
}
