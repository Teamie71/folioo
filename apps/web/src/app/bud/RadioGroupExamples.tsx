'use client';

import { useState, type ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { RadioGroup } from '@/components/bud/Select/RadioGroup';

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

const majors = [
  { value: 'any', label: '전공과 관계없이 찾기' },
  { value: 'humanities-social', label: '인문·사회' },
  { value: 'language', label: '어문' },
  { value: 'business', label: '경영' },
  { value: 'economics', label: '경제' },
  { value: 'media-communication', label: '미디어커뮤니케이션' },
  { value: 'natural-science', label: '자연과학' },
  { value: 'math-stats', label: '수리·통계' },
  { value: 'engineering', label: '공학계열' },
  { value: 'computer-science', label: '컴퓨터공학' },
  { value: 'art-design', label: '예술·디자인' },
  { value: 'other', label: '기타' },
];

/** 직무 찾기 전공: 진입 모션. 다시 보기를 누르면 처음부터 다시 나타난다. */
function MajorExample() {
  const [major, setMajor] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  return (
    <ExampleCard
      title='직무 찾기 – 전공'
      meta='Chip · entrance. 다시 누른 칩은 선택을 유지한다.'
      action={
        <button
          type='button'
          onClick={() => setRun((count) => count + 1)}
          className={`${text.caption.caption1.semibold} ${color.text.link} underline`}
        >
          진입 모션 다시 보기
        </button>
      }
    >
      <RadioGroup
        key={run}
        appearance='chip'
        entrance
        label={
          <span className={`block ${text.header.h4}`}>전공을 반영할까요?</span>
        }
        description={
          <>
            선택한 전공을 직무 추천에 반영해요.
            <br />
            일부 전공은 추천 대상 직무가 한정될 수 있어요.
          </>
        }
        options={majors}
        value={major}
        onValueChange={setMajor}
        // 직무 찾기 시안 배치: 설명과 24px, '전공과 관계없이 찾기'는 혼자 한 줄, 칩 사이 가로 10px.
        // 칩은 굵은 글자 기준 너비라 시안보다 1~2px 넓다. 최대 너비를 모바일 283px(시안 278) · PC 438px(시안 429)로 두어
        // 시안과 같은 줄바꿈(모바일 4 · 2 · 3 · 2, PC 5 · 4 · 2)을 맞춘다.
        optionsClassName='mt-[0.75rem] max-w-[17.6875rem] gap-x-[0.625rem] md:max-w-[27.375rem] [&>label:first-child]:mr-[100%]'
      />
    </ExampleCard>
  );
}

const likert = [
  { value: '1', label: '매우 그렇다' },
  { value: '2', label: '그렇다' },
  { value: '3', label: '조금 그렇다' },
  { value: '4', label: '조금 그렇지 않다' },
  { value: '5', label: '그렇지 않다' },
  { value: '6', label: '전혀 그렇지 않다' },
];

const questions = [
  '누군가에게 도움이 되는 일을 할 때 보람을 느낀다.',
  '새로운 아이디어를 떠올리고 표현하는 것이 즐겁다.',
  '정해진 절차에 따라 일을 정확하게 처리하는 것이 편하다.',
];

/** 직무 찾기 흥미: 방향키로 옮기면 바로 선택된다. */
function InterestExample() {
  const [answers, setAnswers] = useState<Record<number, string>>({ 1: '2' });
  return (
    <ExampleCard
      title='직무 찾기 – 흥미'
      meta='Scale. 앞 세 원은 동의, 뒤 세 원은 비동의. 방향키로 옮기면 바로 선택된다.'
    >
      <div className='flex max-w-[31rem] flex-col gap-[2rem]'>
        {questions.map((question, index) => (
          <RadioGroup
            key={question}
            appearance='scale'
            label={`${index + 1}. ${question}`}
            scaleLabels={{ start: '그렇다', end: '그렇지 않다' }}
            options={likert}
            value={answers[index] ?? null}
            onValueChange={(next) =>
              setAnswers((prev) => ({ ...prev, [index]: next }))
            }
          />
        ))}
      </div>
    </ExampleCard>
  );
}

const pair = [
  {
    value: 'salary',
    label: '높은 연봉',
    description:
      '초봉이 평균의 1.5배지만,\n매일 야근하고 주말에도 연락을 받아요.',
  },
  {
    value: 'balance',
    label: '워라밸',
    description:
      '매일 18시에 퇴근하고 주말은 온전히 쉴 수 있지만,\n초봉은 평균의 0.8배예요.',
  },
];

/** 직무 찾기 가치관: 방향키는 포커스만 옮기고, 클릭 · Enter · Space로 확정한다. */
function ValuesExample() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <ExampleCard
      title='직무 찾기 – 가치관'
      meta='Card. 방향키는 포커스만 옮기고 클릭 · Enter · Space로 확정한다. Hover는 배경만 바뀐다.'
      action={
        picked && (
          <button
            type='button'
            onClick={() => setPicked(null)}
            className={`${text.caption.caption1.semibold} ${color.text.link} underline`}
          >
            선택 지우기
          </button>
        )
      }
    >
      <RadioGroup
        appearance='card'
        aria-label='더 중요한 조건'
        options={pair}
        value={picked}
        onValueChange={setPicked}
        optionsClassName='grid gap-[1rem] md:grid-cols-2'
      />
    </ExampleCard>
  );
}

const channels = [
  { value: 'friend', label: '지인 추천/ 입소문' },
  { value: 'instagram', label: '인스타그램' },
  { value: 'search', label: '검색 (네이버, 구글 등)' },
  { value: 'community', label: '커뮤니티 (에브리타임, 링커리어 등)' },
  { value: 'ai', label: 'AI (ChatGPT, Gemini, Claude 등) 추천' },
];

/** 피드백 객관식: 필수 질문. 고르지 않고 제출하면 오류 문구를 보여 준다. */
function FeedbackExample() {
  const [channel, setChannel] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  return (
    <ExampleCard
      title='피드백 – 처음 알게 된 경로'
      meta='Row · required. 고르지 않고 제출하면 오류 문구가 나온다.'
    >
      <RadioGroup
        appearance='row'
        required
        label={
          <span className={text.body.body1.semibold}>
            1. Folioo를 어떻게 처음 알게 되셨나요?
          </span>
        }
        options={channels}
        value={channel}
        onValueChange={setChannel}
        errorMessage={
          submitted && !channel ? '처음 알게 된 경로를 골라주세요.' : undefined
        }
      />
      <button
        type='button'
        onClick={() => setSubmitted(true)}
        className={`${text.caption.caption1.semibold} ${color.text.link} self-start underline`}
      >
        제출해 보기
      </button>
    </ExampleCard>
  );
}

/** Appearance별 비활성 상태. */
function DisabledExample() {
  return (
    <ExampleCard
      title='Disabled'
      meta='묶음 전체 비활성. 선택된 보기도 함께 흐려진다.'
    >
      <div className='flex flex-col gap-[1.5rem]'>
        <RadioGroup
          appearance='row'
          aria-label='Row 비활성'
          options={channels.slice(0, 2)}
          defaultValue='friend'
          disabled
        />
        <RadioGroup
          appearance='chip'
          aria-label='Chip 비활성'
          options={majors.slice(1, 4)}
          defaultValue='language'
          disabled
        />
        <RadioGroup
          appearance='scale'
          aria-label='Scale 비활성'
          className='max-w-[31rem]'
          scaleLabels={{ start: '그렇다', end: '그렇지 않다' }}
          options={likert}
          defaultValue='2'
          disabled
        />
        <RadioGroup
          appearance='card'
          aria-label='Card 비활성'
          options={pair}
          defaultValue='balance'
          disabled
          optionsClassName='grid gap-[1rem] md:grid-cols-2'
        />
      </div>
    </ExampleCard>
  );
}

export function RadioGroupExamples() {
  return (
    <div className='flex flex-col gap-[1rem]'>
      <MajorExample />
      <InterestExample />
      <ValuesExample />
      <FeedbackExample />
      <DisabledExample />
    </div>
  );
}
