import { useState } from 'react';
import { color, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { Card } from '@/components/bud/Card/Card';
import { Video } from '@/components/bud/Content/Video';
import { ActivityPreviewArrowIcon } from '@/components/bud/Icons';
import {
  ActivityPreview,
  ActivityPreviewSection,
} from '@/components/bud/Modal/ActivityPreview';
import { Tabs } from '@/components/bud/Select/Tabs';

import * as styles from './CardCompositions.css';

const steps = [
  ['지원 정보', '기업과 직무, JD를 입력하여 맞춤 첨삭을 시작하세요.'],
  [
    '포트폴리오 업로드',
    'PDF 포트폴리오를 업로드하면 AI 컨설턴트가 문서의 구조와 내용을 파악해 첨삭을 준비해요.',
  ],
  [
    '기업 분석',
    '지원 기업의 분석 자료를 확인하고 포트폴리오에서 강조할 부분을 알려 주세요.',
  ],
  [
    '첨삭 결과',
    '총평과 활동별 개선 방향을 확인하고 수정 예시를 참고해 서류를 완성하세요.',
  ],
];

export function CardWalkthrough() {
  const [current, setCurrent] = useState(0);
  return (
    <Card surface='elevated' className='w-full max-w-[22.5rem]'>
      <div className='flex min-w-0 flex-col gap-4 p-4 text-center'>
        <h5 className={text.header.h5}>How It Works</h5>
        <Tabs
          appearance='underline'
          aria-label='카드 첨삭 단계'
          value={String(current)}
          onValueChange={(value) => setCurrent(Number(value))}
          items={steps.map(([title, description], i) => ({
            label: `STEP 0${i + 1}`,
            value: String(i),
            panel:
              current === i ? (
                <div className='flex min-w-0 flex-col gap-4 pt-4'>
                  <div className='grid grid-cols-[2rem_1fr_2rem] items-center'>
                    <div>
                      {i > 0 && (
                        <IconButton
                          size='hug'
                          aria-label='앞 단계 보기'
                          onClick={() => setCurrent(i - 1)}
                          icon={
                            <ActivityPreviewArrowIcon className='size-6 rotate-180' />
                          }
                        />
                      )}
                    </div>
                    <h6 className={`${text.header.h5} ${color.text.selected}`}>
                      {title}
                    </h6>
                    <div>
                      {i < steps.length - 1 && (
                        <IconButton
                          size='hug'
                          aria-label='뒤 단계 보기'
                          onClick={() => setCurrent(i + 1)}
                          icon={<ActivityPreviewArrowIcon className='size-6' />}
                        />
                      )}
                    </div>
                  </div>
                  <Video
                    src={`/videos/correction${i + 1}.mp4`}
                    poster={`/images/correction${i + 1}-poster.jpg`}
                    frame='plain'
                    fit='cover'
                    aspectRatio='16 / 9'
                    muted
                    loop
                    playsInline
                    preload='metadata'
                    showPlaybackControl
                    aria-label={`${title} 과정`}
                  />
                  <p
                    className={`min-h-16 break-keep ${text.caption.caption1.regular}`}
                  >
                    {description}
                  </p>
                </div>
              ) : null,
          }))}
        />
      </div>
    </Card>
  );
}

const projects = [
  {
    title: '교내 중고 거래 서비스 기획',
    role: '기존 커뮤니티 이용자 20명을 인터뷰하고 판매자와 구매자의 행동을 분석했습니다.',
    result: '검색부터 거래까지의 과정을 5단계에서 3단계로 줄였습니다.',
  },
  {
    title: '고객 지원 가이드 개선',
    role: '고객 문의 200건을 분석하고 자주 묻는 질문을 유형별로 정리했습니다.',
    result: '안내 문구를 개선해 반복 문의를 30% 줄였습니다.',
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
            <ActivityPreviewSection
              title='담당업무'
              items={[{ id: 'role', text: project.role }]}
            />
            <ActivityPreviewSection
              title='주요성과'
              items={[{ id: 'result', text: project.result }]}
            />
          </ActivityPreview>
        </div>
      )}
    </div>
  );
}
