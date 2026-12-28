'use client';

import { type ReactNode, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import {
  ChevronDownSmallIcon,
  ChevronRightIcon,
  SidebarPanelIcon,
} from '@/components/bud/Icons';
import {
  StatusIndicator,
  type StatusIndicatorStatus,
} from '@/components/bud/Alert/StatusIndicator';

const statusLabels: Record<StatusIndicatorStatus, string> = {
  working: '작업 진행 중',
  active: '응답 생성 중',
  success: '성공 응답 수신',
  error: '실패 응답 수신',
};

const statuses: StatusIndicatorStatus[] = [
  'working',
  'active',
  'success',
  'error',
];

const activities: { title: string; status?: StatusIndicatorStatus }[] = [
  { title: '새로운 활동 1', status: 'working' },
  { title: '새로운 활동 2', status: 'success' },
  { title: '새로운 활동 3', status: 'error' },
  { title: '새로운 활동 4' },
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

function GroupTitle({ title, open }: { title: string; open?: boolean }) {
  const Icon = open ? ChevronDownSmallIcon : ChevronRightIcon;
  return (
    <div className='flex h-[2rem] items-center gap-[0.5rem] px-[0.5rem]'>
      <Icon color='default' aria-hidden />
      <span className={text.body.body2.regular}>{title}</span>
    </div>
  );
}

// 배치는 Figma 시안(14890:520)의 에이전트 리스트 패널 값이다.
function AgentList() {
  const [selected, setSelected] = useState(activities[0].title);

  return (
    <div
      className={`relative w-full max-w-[25rem] px-[1.25rem] pt-[1.75rem] pb-[1.625rem] ${color.bg.subtle}`}
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 start-0 w-px ${color.bg.skeleton}`}
      />
      <div className='flex items-center gap-[0.75rem]'>
        <span className='flex size-[2rem] items-center justify-center'>
          <SidebarPanelIcon color='default' aria-hidden />
        </span>
        <p className={text.body.body2.semibold}>AI 에이전트를 선택해 주세요.</p>
      </div>
      <div className='mt-[1.25rem] flex flex-col gap-[0.25rem] ps-[2rem]'>
        <GroupTitle title='2026' open />
        <ul className='mb-[0.5rem] flex flex-col gap-[0.25rem] ps-[1.5rem]'>
          {activities.map(({ title, status }) => (
            <li key={title}>
              <button
                type='button'
                aria-current={title === selected || undefined}
                onClick={() => setSelected(title)}
                className={`flex h-[2rem] w-full cursor-pointer items-center gap-[0.625rem] ps-[0.625rem] pe-[0.25rem] ${radius.md} ${text.body.body2.regular} ${title === selected ? color.bg.skeleton : ''}`}
              >
                <span className='truncate'>{title}</span>
                {status && (
                  <StatusIndicator
                    status={status}
                    label={statusLabels[status]}
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
        <GroupTitle title='2025' />
        <GroupTitle title='미분류' />
      </div>
    </div>
  );
}

export function StatusIndicatorExamples() {
  return (
    <div className='flex flex-col gap-[2rem]'>
      <ExampleCard title='에이전트 활동 행'>
        <AgentList />
      </ExampleCard>
      <ExampleCard title='에이전트 응답 대기 (active)'>
        <div
          className={`flex w-full max-w-[25rem] flex-col gap-[1.5rem] border p-[1.25rem] ${radius.lg} ${color.border.divider} ${color.bg.subtle}`}
        >
          <StatusIndicator
            status='active'
            label='경험 내용을 정리하고 있어요...'
            showLabel
          />
          <StatusIndicator
            status='active'
            label='업로드한 포트폴리오에서 핵심 성과와 역할을 추출하고 있어요...'
            showLabel
            description='AI 에이전트의 작업이 끝날 때까지 이 활동의 편집이 잠시 제한돼요.'
          />
        </div>
      </ExampleCard>
      <ExampleCard title='상태 문구 함께 표시 (showLabel)'>
        <div className='flex flex-wrap items-center gap-x-[2rem] gap-y-[0.5rem]'>
          {statuses.map((status) => (
            <StatusIndicator
              key={status}
              status={status}
              label={statusLabels[status]}
              showLabel
            />
          ))}
        </div>
      </ExampleCard>
    </div>
  );
}
