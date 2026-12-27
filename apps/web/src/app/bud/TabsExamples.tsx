'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PlusIcon, RemoveCircleIcon } from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import { Tabs } from '@/components/bud/Select/Tabs';
import { ActionButton } from '@/components/bud/Button/ActionButton';

function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col gap-[1rem] border p-[1rem] ${radius.md} ${color.border.divider}`}
    >
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
    </section>
  );
}

function PanelBody({ children }: { children: ReactNode }) {
  return (
    <div
      className={`border-t p-[1rem] ${color.border.divider} ${text.body.body2.regular}`}
    >
      {children}
    </div>
  );
}

function PdfActivityExample() {
  const [activities, setActivities] = useState([
    { value: 'activity-1', label: '활동 1', status: '글자 수 한도 초과' },
    { value: 'activity-2', label: '활동 2' },
  ]);
  const [value, setValue] = useState('activity-1');
  const nextId = useRef(3);
  const container = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusAfterChange = useRef(false);

  useLayoutEffect(() => {
    if (!focusAfterChange.current) return;
    focusAfterChange.current = false;
    const selectedTab = container.current?.querySelector<HTMLButtonElement>(
      '[role="tab"][aria-selected="true"]',
    );
    (selectedTab ?? addButton.current)?.focus();
  }, [activities]);

  function removeActivity(activityId: string) {
    const remaining = activities.filter(
      (activity) => activity.value !== activityId,
    );
    focusAfterChange.current = true;
    setActivities(remaining);
    if (value === activityId) setValue(remaining[0]?.value ?? '');
  }

  function addActivity() {
    const id = nextId.current++;
    const activity = { value: `activity-${id}`, label: `활동 ${id}` };
    focusAfterChange.current = true;
    setActivities([...activities, activity]);
    setValue(activity.value);
  }

  return (
    <Example title='PDF 활동'>
      <div ref={container}>
        <Tabs
          aria-label='PDF 활동 목록'
          value={value}
          onValueChange={setValue}
          items={activities.map((activity) => ({
            ...activity,
            panel: <PanelBody>{activity.label}에서 추출한 텍스트</PanelBody>,
            action: {
              label: `${activity.label} 삭제`,
              icon: <RemoveCircleIcon />,
              onClick: () => removeActivity(activity.value),
            },
          }))}
          listAction={
            activities.length < 4
              ? {
                  label: '활동 추가',
                  icon: <PlusIcon />,
                  onClick: addActivity,
                  ref: addButton,
                }
              : undefined
          }
        />
        {activities.length === 0 && (
          <PanelBody>활동을 추가해 주세요.</PanelBody>
        )}
      </div>
    </Example>
  );
}

const correctionResults = [
  { value: 'application', label: '지원 정보' },
  { value: 'summary', label: '총평' },
  { value: 'activity-1', label: '활동 1' },
  { value: 'activity-2', label: '활동 2' },
] as const;

const categories = [
  {
    value: 'overview',
    label: '상세정보',
    description: '프로젝트의 목표와 역할을 정리했어요.',
  },
  {
    value: 'process',
    label: '진행과정',
    description: '진행 단계와 기여한 내용을 정리했어요.',
    status: '글자 수 한도 초과',
  },
  {
    value: 'problem',
    label: '문제해결',
    description: '문제의 원인과 해결 방법을 적어요.',
  },
  {
    value: 'learning',
    label: '배운 점',
    description: '활동을 통해 배운 점을 적어요.',
  },
] as const;

const steps = [
  { value: 'application', label: 'STEP 01', title: '지원 정보' },
  { value: 'upload', label: 'STEP 02', title: '포트폴리오 업로드' },
  { value: 'analysis', label: 'STEP 03', title: '기업 분석' },
  { value: 'results', label: 'STEP 04', title: '첨삭 결과' },
] as const;

function UnderlineExample() {
  const [step, setStep] =
    useState<(typeof steps)[number]['value']>('application');
  const index = steps.findIndex(({ value }) => value === step);
  const items = steps.map((item) => ({
    ...item,
    panel: <PanelBody>{item.title}</PanelBody>,
  }));

  return (
    <Example title='랜딩 How It Works'>
      <Tabs
        appearance='underline'
        aria-label='첨삭 단계'
        items={items}
        value={step}
        onValueChange={setStep}
      />
      <div className='w-full max-w-[22.5rem]'>
        <Tabs
          appearance='underline'
          aria-label='모바일 첨삭 단계'
          items={items}
          value={step}
          onValueChange={setStep}
        />
      </div>
      <div className='flex gap-[0.5rem]'>
        <ActionButton
          size='s'
          variant='brandOutline'
          disabled={index === 0}
          onClick={() => setStep(steps[index - 1].value)}
        >
          이전 단계
        </ActionButton>
        <ActionButton
          size='s'
          variant='brandOutline'
          disabled={index === steps.length - 1}
          onClick={() => setStep(steps[index + 1].value)}
        >
          다음 단계
        </ActionButton>
      </div>
    </Example>
  );
}

export function TabsExamples() {
  return (
    <div className='flex min-w-0 flex-col gap-[1.5rem]'>
      <Example title='첨삭 결과'>
        <Tabs
          aria-label='첨삭 결과 목록'
          defaultValue='summary'
          items={correctionResults.map((item) => ({
            ...item,
            panel: <PanelBody>{item.label}의 첨삭 결과</PanelBody>,
          }))}
        />
      </Example>
      <PdfActivityExample />
      <Example title='PDF 카테고리'>
        <Tabs
          appearance='category'
          aria-label='PDF 편집 카테고리'
          items={categories.map((item) => ({
            ...item,
            panel: <PanelBody>{item.description}</PanelBody>,
          }))}
        />
      </Example>
      <UnderlineExample />
    </div>
  );
}
