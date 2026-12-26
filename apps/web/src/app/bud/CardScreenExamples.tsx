import { useEffect, useRef, useState, type UIEvent } from 'react';
import { color } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { Card } from '@/components/bud/Card/Card';
import { Video } from '@/components/bud/Content/Video';
import { ChevronRightIcon } from '@/components/bud/Icons';
import {
  ActivityPreview,
  ActivityPreviewSection,
} from '@/components/bud/Modal/ActivityPreview';
import { Tabs } from '@/components/bud/Select/Tabs';

import * as styles from './CardCompositions.css';
import * as walkthrough from './CardWalkthrough.css';
import { activitySections } from './modalExampleData';

const steps = [
  ['지원 정보', '기업과 직무, JD를 입력하여 맞춤 첨삭을 시작하세요.'],
  [
    '포트폴리오 업로드',
    '가지고 있는 PDF 포트폴리오를 업로드하면, AI 컨설턴트가 문서의 구조와 내용을 빠짐없이 파악하여 첨삭을 준비해요.',
  ],
  [
    '기업 분석',
    'AI 컨설턴트가 최신 정보를 반영하여 지원하는 기업의 심층 분석 자료를 생성해요. 강조할 부분을 정해주시면, 참고하여 첨삭을 진행할게요.',
  ],
  [
    '첨삭 결과',
    '총평과 구체적인 개선 방향이 제시된 지원 맞춤 첨삭 보고서를 받아보세요! 수정 예시를 함께 제공하여, 가이드대로 고치기만 하면 바로 서류가 완성돼요.',
  ],
];

export function CardWalkthrough() {
  const [current, setCurrent] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef(0);
  const pendingStep = useRef<number | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const observer = new ResizeObserver(() => {
      pendingStep.current = null;
      track.scrollLeft = currentRef.current * track.clientWidth;
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  function selectStep(index: number) {
    currentRef.current = index;
    setCurrent(index);
  }

  function scrollToStep(index: number) {
    const track = trackRef.current;
    if (!track?.clientWidth) return;

    const nextIndex = Math.max(0, Math.min(index, steps.length - 1));
    pendingStep.current = nextIndex;
    selectStep(nextIndex);
    track.scrollTo({
      left: nextIndex * track.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  function handleMediaScroll(event: UIEvent<HTMLDivElement>) {
    const track = event.currentTarget;
    const width = track.clientWidth;
    if (!width) return;

    if (pendingStep.current !== null) {
      if (Math.abs(track.scrollLeft - pendingStep.current * width) > 1) return;
      pendingStep.current = null;
    }

    const index = Math.min(
      steps.length - 1,
      Math.max(0, Math.round(track.scrollLeft / width)),
    );
    if (index !== currentRef.current) selectStep(index);
  }

  function allowManualScroll() {
    pendingStep.current = null;
  }

  return (
    <Card surface='elevated' className={walkthrough.card}>
      <div className={walkthrough.stage}>
        <div aria-hidden className={walkthrough.mediaGlow} />
        <p className={walkthrough.heading}>How It Works</p>
        <Tabs
          appearance='underline'
          aria-label='카드 첨삭 단계'
          value={String(current)}
          onValueChange={(value) => scrollToStep(Number(value))}
          className={walkthrough.tabs}
          items={steps.map(([title, description], index) => ({
            label: `STEP 0${index + 1}`,
            value: String(index),
            panel: (
              <div className={walkthrough.panel}>
                <div className={walkthrough.stepHeader}>
                  {index > 0 && (
                    <IconButton
                      size='hug'
                      className={walkthrough.previous}
                      aria-label='앞 단계 보기'
                      onClick={() => scrollToStep(index - 1)}
                      icon={
                        <ChevronRightIcon
                          color='primary'
                          width={20}
                          height={20}
                          className={walkthrough.arrowPrevious}
                        />
                      }
                    />
                  )}
                  <h6 className={walkthrough.title}>{title}</h6>
                  {index < steps.length - 1 && (
                    <IconButton
                      size='hug'
                      className={walkthrough.next}
                      aria-label='뒤 단계 보기'
                      onClick={() => scrollToStep(index + 1)}
                      icon={
                        <ChevronRightIcon
                          color='primary'
                          width={20}
                          height={20}
                        />
                      }
                    />
                  )}
                </div>
                <div aria-hidden className={walkthrough.mediaSpace} />
                <p className={walkthrough.description}>{description}</p>
              </div>
            ),
          }))}
        />
        <div
          ref={trackRef}
          className={walkthrough.track}
          tabIndex={-1}
          onScroll={handleMediaScroll}
          onPointerDown={allowManualScroll}
          onTouchStart={allowManualScroll}
          onWheel={allowManualScroll}
          onKeyDown={allowManualScroll}
        >
          {steps.map(([title], index) => (
            <div
              key={title}
              className={walkthrough.slide}
              inert={index !== current}
            >
              <Video
                src={`/videos/correction${index + 1}.mp4`}
                poster={`/images/correction${index + 1}-poster.jpg`}
                frame='plain'
                fit='cover'
                aspectRatio='auto'
                className={walkthrough.video}
                autoPlay={index === current}
                muted
                loop
                playsInline
                preload='metadata'
                aria-label={`${title} 과정`}
              />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

const projects = [
  {
    title: '교내 중고 거래 서비스 기획',
    sections: activitySections,
  },
  {
    title: '고객 지원 가이드 개선',
    sections: [
      {
        title: '상세정보',
        lines: [
          '진행 기간: 2024.03 ~ 2024.04 (2개월)',
          '프로젝트 목적: 고객이 상담을 요청하기 전에 도움말에서 해결 방법을 찾을 수 있도록 안내 개선',
          '프로젝트 범위 및 역할: 고객 문의 분석, FAQ 구조 설계, 지원팀과 배포 후 변화 확인',
          '주요 도구: 고객 상담 기록, Notion, Figma',
        ],
      },
      {
        title: '주요성과',
        lines: [
          '안내 문구와 도움말 위치를 조정한 뒤 반복 문의 30% 감소',
          '결제·계정·서비스 이용 관련 FAQ 정리',
          '상담이 필요한 경우 고객이 준비할 정보를 미리 확인할 수 있도록 안내 추가',
        ],
      },
      {
        title: '담당업무',
        lines: [
          '고객 문의 200건을 유형과 발생 원인별로 분류',
          '고객이 도움말을 찾는 경로를 확인하고 문의가 반복되는 화면 기록',
          '고객이 자주 쓰는 표현으로 FAQ 제목과 본문 수정',
          '모바일에서 안내를 읽고 해결 절차를 따라갈 수 있는지 테스트',
          '지원팀과 상담으로 넘겨야 하는 문의 기준 정리',
        ],
      },
      {
        title: '문제해결',
        lines: [
          '고객이 입력하는 검색어와 기존 도움말 제목이 달라 필요한 안내를 찾기 어려웠어요.',
          '실제 문의에 등장한 표현을 제목에 반영하고, 문제가 생기는 화면에서 관련 FAQ로 바로 이동할 수 있게 연결했어요.',
        ],
      },
      {
        title: '배운 점',
        lines: [
          '고객이 사용하는 표현으로 안내하면 검색 결과에서 필요한 정보를 더 쉽게 알아볼 수 있다는 점을 배웠어요.',
          '변경 전후의 반복 문의를 비교해 효과를 확인하고, 새로 늘어나는 문의도 계속 살펴보기로 했어요.',
        ],
      },
    ],
  },
];

export function ExperienceMapCard() {
  const [index, setIndex] = useState<number | null>(null);
  const project = projects[index ?? 0];
  return (
    <div
      className={`relative isolate flex flex-wrap justify-center gap-4 rounded-xl p-6 ${color.bg.subtle}`}
    >
      {projects.map(({ title }, i) => (
        <ActionButton
          key={title}
          size='s'
          variant='neutralOutline'
          onClick={() => setIndex(i)}
        >
          {title}
        </ActionButton>
      ))}
      {index !== null && (
        <div className={styles.preview}>
          <ActivityPreview
            open
            title={project.title}
            onOpenChange={(open) => {
              if (!open) setIndex(null);
            }}
            onPrevious={index > 0 ? () => setIndex(index - 1) : undefined}
            onNext={
              index < projects.length - 1
                ? () => setIndex(index + 1)
                : undefined
            }
          >
            {project.sections.map(({ title, lines }) => (
              <ActivityPreviewSection
                key={title}
                title={title}
                items={lines.map((line) => ({ id: line, text: line }))}
              />
            ))}
          </ActivityPreview>
        </div>
      )}
    </div>
  );
}
