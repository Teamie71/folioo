'use client';

import { type ReactNode, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  EmptyState,
  type EmptyStateLayout,
} from '@/components/bud/Alert/EmptyState';
import { PlusIcon } from '@/components/bud/Icons';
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

function SearchIcon() {
  return (
    <svg width='24' height='24' viewBox='0 0 24 24' fill='none' aria-hidden>
      <path
        d='M21.4073 19.7527L16.9969 15.3422C18.0588 13.9286 18.632 12.208 18.63 10.44C18.63 5.92406 14.9559 2.25 10.44 2.25C5.92406 2.25 2.25 5.92406 2.25 10.44C2.25 14.9559 5.92406 18.63 10.44 18.63C12.208 18.632 13.9286 18.0588 15.3422 16.9969L19.7527 21.4073C19.9759 21.6069 20.2671 21.7135 20.5664 21.7051C20.8658 21.6967 21.1506 21.574 21.3623 21.3623C21.574 21.1506 21.6967 20.8658 21.7051 20.5664C21.7135 20.2671 21.6069 19.9759 21.4073 19.7527ZM4.59 10.44C4.59 9.28298 4.9331 8.15194 5.5759 7.18992C6.21871 6.22789 7.13235 5.47808 8.2013 5.03531C9.27025 4.59253 10.4465 4.47668 11.5813 4.70241C12.7161 4.92813 13.7584 5.48529 14.5766 6.30343C15.3947 7.12156 15.9519 8.16393 16.1776 9.29872C16.4033 10.4335 16.2875 11.6098 15.8447 12.6787C15.4019 13.7476 14.6521 14.6613 13.6901 15.3041C12.7281 15.9469 11.597 16.29 10.44 16.29C8.88906 16.2881 7.40217 15.6712 6.30548 14.5745C5.2088 13.4778 4.59186 11.9909 4.59 10.44Z'
        fill='currentColor'
      />
    </svg>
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
          <SearchIcon />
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
