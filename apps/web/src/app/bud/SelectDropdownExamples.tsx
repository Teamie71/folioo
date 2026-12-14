'use client';

import { useState, type ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { SelectDropdown } from '@/components/bud/Select/SelectDropdown';

function ExampleCard({
  title,
  meta,
  action,
  children,
}: {
  title: string;
  meta: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`flex flex-col items-stretch gap-4 border p-4 ${radius.md} ${color.bg.default} ${color.border.divider}`}
    >
      <div className='flex items-start justify-between gap-4'>
        <div className='flex flex-col gap-[0.25rem]'>
          <h4 className={text.body.body2.semibold}>{title}</h4>
          <span
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            {meta}
          </span>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const withdrawReasons = [
  { value: '1', label: '이미 취업에 성공했어요.' },
  { value: '2', label: '이용권 금액이 너무 비싸요.' },
  { value: '3', label: '생성된 결과물이 마음에 들지 않아요.' },
  { value: '4', label: '기타' },
];

/** 회원 탈퇴 사유 선택(레거시 화면 문구 · 너비 그대로). */
function WithdrawExample() {
  const [reason, setReason] = useState<string | null>(null);
  return (
    <ExampleCard
      title='회원 탈퇴 – 탈퇴 이유'
      meta='실제 사용. 질문은 화면 제목이 맡아 라벨 없이 aria-label로 이름을 준다.'
    >
      <SelectDropdown
        aria-label='탈퇴 이유'
        placeholder='탈퇴 이유 선택'
        options={withdrawReasons}
        value={reason}
        onValueChange={setReason}
        className='max-w-[23.5rem]'
      />
    </ExampleCard>
  );
}

const sampleOptions = [
  { value: 'a', label: '문항1' },
  { value: 'b', label: '문항2' },
  { value: 'c', label: '문항3' },
];

/** Figma 변형: Default · Disabled · Invalid. Invalid는 제출을 눌러 확인한다. */
function StatesExample() {
  const [value, setValue] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  return (
    <ExampleCard
      title='상태'
      meta='Default · Required + Invalid · Disabled. Invalid는 테두리만 바뀐다.'
      action={
        <button
          type='button'
          onClick={() => setSubmitted(true)}
          className={`${text.caption.caption1.semibold} ${color.text.link} underline`}
        >
          선택 없이 제출
        </button>
      }
    >
      <div className='grid gap-6 md:grid-cols-3'>
        <SelectDropdown label='라벨' options={sampleOptions} />
        <SelectDropdown
          label='라벨'
          required
          options={sampleOptions}
          value={value}
          onValueChange={setValue}
          invalid={submitted && value == null}
        />
        <SelectDropdown
          label='라벨'
          options={sampleOptions}
          defaultValue='b'
          disabled
        />
      </div>
    </ExampleCard>
  );
}

const longOptions = Array.from({ length: 24 }, (_, index) => ({
  value: String(index + 1),
  label: `${index + 1}번 문항`,
  disabled: index === 3,
}));

/** 긴 목록: 화면에 남은 공간만큼만 열리고 안에서 스크롤. 아래가 모자라면 위로 연다. */
function LongListExample() {
  return (
    <ExampleCard
      title='긴 목록 · 위로 열림'
      meta='24개 · 4번 문항 비활성. 화면 아래쪽으로 스크롤해 열면 위로 열린다. 글자 입력 이동은 숫자로 확인.'
    >
      <div className='max-w-[23.5rem]'>
        <SelectDropdown label='문항' options={longOptions} defaultValue='12' />
      </div>
    </ExampleCard>
  );
}

export function SelectDropdownExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <WithdrawExample />
      <StatesExample />
      <LongListExample />
    </div>
  );
}
