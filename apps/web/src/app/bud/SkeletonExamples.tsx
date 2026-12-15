import type { ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ChevronDownSmallIcon, KebabMenuIcon } from '@/components/bud/Icons';
import { Skeleton } from '@/components/bud/Alert/Skeleton';

// 띠 너비와 배치는 Figma 시안(14890:375) 값이다.
const listSections = [
  [280, 1036, 585, 722, 666],
  [342, 235, 206, 484],
];

const mobileLines: { width: number; indent?: boolean }[] = [
  { width: 280 },
  { width: 288 },
  { width: 256, indent: true },
  { width: 269, indent: true },
  { width: 218, indent: true },
  { width: 293 },
  { width: 264, indent: true },
  { width: 27, indent: true },
  { width: 293 },
  { width: 260, indent: true },
  { width: 164, indent: true },
  { width: 280 },
  { width: 258, indent: true },
  { width: 124, indent: true },
];

const mobileTitles = [
  '상세정보',
  '주요성과',
  '담당업무',
  '문제해결',
  '배운 점',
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

function ExperienceList() {
  return (
    <div
      role='status'
      aria-label='콘텐츠 로딩 중'
      className='flex w-full flex-col gap-[1.75rem]'
    >
      <Skeleton textStyle='h5' width={94} />
      {listSections.map((lines, index) => (
        <div key={index} className='flex flex-col gap-[0.5rem]'>
          <Skeleton textStyle='body2' width={56} />
          <div className='flex flex-col p-[1rem]'>
            {lines.map((width) => (
              <Skeleton key={width} textStyle='textfield' width={width} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function AgentPanel() {
  return (
    <div
      role='status'
      aria-label='대화 내역 불러오는 중'
      className={`w-full max-w-[24.625rem] p-[1rem] ${radius.lg} ${color.bg.subtle}`}
    >
      <div className='flex flex-col gap-[2rem]'>
        <Skeleton
          shape='block'
          tone='strong'
          width={186}
          height={32}
          className='self-end'
          style={{ borderRadius: '10px 10px 2px 10px' }}
        />
        <div className='flex flex-col'>
          <Skeleton textStyle='body2' tone='strong' width={232} />
          <Skeleton textStyle='body2' tone='strong' width={215} />
          <Skeleton textStyle='body2' tone='strong' width={220} />
        </div>
      </div>
    </div>
  );
}

function MobileTitle({
  title,
  expanded,
}: {
  title: string;
  expanded: boolean;
}) {
  return (
    <div
      className={`flex h-[2.5rem] items-center justify-between px-[0.625rem] ${radius.md} ${color.bg.hover}`}
    >
      <span className='flex items-center gap-[0.25rem]'>
        <ChevronDownSmallIcon
          color='default'
          aria-hidden
          className={expanded ? undefined : '-rotate-90'}
        />
        <span
          className={
            expanded ? text.body.body2.semibold : text.body.body2.regular
          }
        >
          {title}
        </span>
      </span>
      <KebabMenuIcon color='default' aria-hidden />
    </div>
  );
}

function MobileDetail({ labeled }: { labeled: boolean }) {
  return (
    <div
      role='status'
      aria-label='콘텐츠 로딩 중'
      className='flex w-full max-w-[20.5rem] flex-col gap-[0.5rem]'
    >
      {mobileTitles.map((title, index) => (
        <div key={title} className='flex flex-col gap-[0.5rem]'>
          {labeled ? (
            <MobileTitle title={title} expanded={index === 0} />
          ) : (
            <Skeleton shape='block' height={40} radius='md' />
          )}
          {index === 0 && (
            <div
              className={`flex flex-col border p-[0.9375rem] ${radius.lg} ${color.bg.default} ${color.border.placeholder}`}
            >
              {mobileLines.map(({ width, indent }, line) => (
                <div key={line} className={indent ? 'ps-[1.5rem]' : undefined}>
                  <Skeleton textStyle='textfield' width={width} />
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function SkeletonExamples() {
  return (
    <div className='flex flex-col gap-[2rem]'>
      <ExampleCard title='경험 리스트 · 활동 상세 PC'>
        <ExperienceList />
      </ExampleCard>
      <ExampleCard title='에이전트 패널 초기 로딩'>
        <AgentPanel />
      </ExampleCard>
      <div className='flex flex-wrap gap-[2rem]'>
        <ExampleCard title='모바일 경험 상세 A (제목 고정)'>
          <div className='w-[20.5rem] max-w-full'>
            <MobileDetail labeled />
          </div>
        </ExampleCard>
        <ExampleCard title='모바일 경험 상세 B (제목도 자리 표시)'>
          <div className='w-[20.5rem] max-w-full'>
            <MobileDetail labeled={false} />
          </div>
        </ExampleCard>
      </div>
    </div>
  );
}
