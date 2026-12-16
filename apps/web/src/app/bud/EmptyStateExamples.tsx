'use client';

import { type ReactNode, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  EmptyState,
  type EmptyStateLayout,
} from '@/components/bud/Alert/EmptyState';
import { PlusIcon } from '@/components/bud/Icons';
import { SearchIcon } from '@bud-design/icons';
import { ActionMenu } from '@/components/bud/Select/ActionMenu';

const sectionTemplates = [
  '상세정보',
  '주요성과',
  '담당업무',
  '문제해결',
  '배운 점',
  '자유 블록',
];

function ExampleCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className='flex min-w-0 flex-col gap-[0.5rem]'>
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
    </section>
  );
}

// PC 배치는 Figma 시안(14890:651), 모바일 배치는 레거시 첨삭 메인 값이다.
const correctionFrame: Record<EmptyStateLayout, string> = {
  desktop:
    'w-full max-w-[73rem] px-[3.5rem] pt-[6rem] pb-[7rem] [&_h5]:mb-[2rem]',
  mobile: 'w-[22.5rem] max-w-full px-[1rem] py-[2rem] [&_h5]:mb-[1rem]',
};

/** 첨삭 메인. 예제에는 첨삭이 없으므로 무엇을 검색해도 결과 없음을 보여준다. */
function CorrectionMain({
  layout,
  defaultKeyword = '',
}: {
  layout: EmptyStateLayout;
  defaultKeyword?: string;
}) {
  const [keyword, setKeyword] = useState(defaultKeyword);

  return (
    <div
      className={`border ${radius.md} ${color.bg.default} ${color.border.divider} ${correctionFrame[layout]}`}
    >
      <h5 className={text.header.h4}>나의 첨삭</h5>
      <div className='relative flex items-center'>
        <input
          type='search'
          aria-label='첨삭 검색'
          placeholder='검색어를 입력하세요.'
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          className={`h-[3rem] w-full border border-[#74777d] ps-[1.25rem] pe-[3.5rem] placeholder:text-[#74777d] [&::-webkit-search-cancel-button]:appearance-none ${radius.full} ${text.body.body2.regular}`}
        />
        <span className='pointer-events-none absolute end-[1.25rem]'>
          <SearchIcon aria-hidden='true' focusable={false} />
        </span>
      </div>
      <div
        aria-live='polite'
        className={layout === 'mobile' ? 'mt-[4.75rem]' : 'mt-[7.5rem]'}
      >
        <EmptyState
          layout={layout}
          message={
            keyword.trim()
              ? '앗, 일치하는 결과가 없어요.'
              : '아직 진행된 첨삭이 없어요.\n지원 상황에 딱 맞는 첨삭을 경험해보세요!'
          }
        />
      </div>
    </div>
  );
}

function ExperienceArea({ children }: { children: ReactNode }) {
  return (
    <div
      className={`flex h-[17.5rem] w-[22.5rem] max-w-full items-center border ${radius.md} ${color.bg.default} ${color.border.divider}`}
    >
      {children}
    </div>
  );
}

function ExperienceEmpty() {
  const [last, setLast] = useState<string | null>(null);

  return (
    <div className='flex flex-col gap-[0.5rem]'>
      <div className='flex flex-wrap gap-[1.5rem]'>
        <ExperienceArea>
          <EmptyState
            type='section'
            message='아직 이 그룹 안에 정리된 활동이 없어요.'
            action={
              <ActionButton
                size='xl'
                variant='elevated'
                icon={<PlusIcon />}
                onClick={() => setLast('새로운 활동 추가')}
              >
                새로운 활동 추가
              </ActionButton>
            }
          />
        </ExperienceArea>
        <ExperienceArea>
          <EmptyState
            type='section'
            message='아직 이 활동 안에 정리된 블록이 없어요.'
            action={
              <ActionMenu
                title='템플릿 선택'
                aria-label='템플릿 선택'
                items={sectionTemplates.map((label) => ({
                  value: label,
                  label,
                  onSelect: () => setLast(`새로운 블록 추가 → ${label}`),
                }))}
                trigger={(props) => (
                  <ActionButton {...props} size='m' variant='neutralOutline'>
                    새로운 블록 추가
                  </ActionButton>
                )}
              />
            }
          />
        </ExperienceArea>
      </div>
      <p
        aria-live='polite'
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {last ? `실행: ${last}` : '버튼을 눌러 보세요.'}
      </p>
    </div>
  );
}

export function EmptyStateExamples() {
  return (
    <div className='flex flex-col gap-[2rem]'>
      <ExampleCard title='첨삭 메인 PC – 나의 첨삭 내역 없음 (list · desktop)'>
        <CorrectionMain layout='desktop' />
      </ExampleCard>
      <ExampleCard title='첨삭 메인 PC – 검색 결과 없음 (list · desktop)'>
        <CorrectionMain layout='desktop' defaultKeyword='서비스 기획' />
      </ExampleCard>
      <div className='flex flex-wrap gap-[2rem]'>
        <ExampleCard title='첨삭 메인 모바일 – 나의 첨삭 내역 없음 (list · mobile)'>
          <CorrectionMain layout='mobile' />
        </ExampleCard>
        <ExampleCard title='첨삭 메인 모바일 – 검색 결과 없음 (list · mobile)'>
          <CorrectionMain layout='mobile' defaultKeyword='서비스 기획' />
        </ExampleCard>
      </div>
      <ExampleCard title='경험 그룹 · 활동 내용 없음 (section · PC · 모바일 공통)'>
        <ExperienceEmpty />
      </ExampleCard>
    </div>
  );
}
