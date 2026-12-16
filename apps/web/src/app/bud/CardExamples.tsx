'use client';

import { useState } from 'react';
import { text, vars } from '@bud-design/tokens';
import { Card, CardContent } from '@/components/bud/Card/Card';
import { Toggle } from '@/components/bud/Select/Toggle';

const options = [
  { value: 'reduce', label: '축소 또는 제외' },
  { value: 'emphasize', label: '구체화하여 강조' },
] as const;

const { spacing, color } = vars;

function ActivityCard({
  title,
  original,
  focus,
  suggestion,
}: {
  title: string;
  original: string;
  focus: string;
  suggestion?: string;
}) {
  const [mode, setMode] = useState<'reduce' | 'emphasize'>('reduce');
  const reduce = mode === 'reduce';
  return (
    <Card title={title}>
      <div
        className={`grid md:grid-cols-2 ${text.textfield}`}
        style={{
          minHeight: 246,
          gap: spacing['2xl'],
          paddingBlock: spacing['2xl'],
          paddingInline: `calc(${spacing.xl} + ${spacing['2xs']})`,
        }}
      >
        <div>
          <span
            style={{
              backgroundColor: reduce ? color.bg.errorLight : undefined,
            }}
          >
            {original}
          </span>{' '}
          <span
            style={{
              backgroundColor: reduce ? undefined : color.bg.successLight,
            }}
          >
            {focus}
          </span>
        </div>
        <div className='flex min-w-0 flex-col' style={{ gap: spacing.md }}>
          <Toggle
            appearance='pill'
            aria-label={`${title} 첨삭 유형`}
            options={options}
            value={mode}
            onValueChange={setMode}
          />
          <p>
            {reduce
              ? '첫 문장은 다음 문장과 의미가 겹쳐요. 핵심 행동부터 시작해 보세요.'
              : (suggestion ?? '강조할 내용이 없습니다.')}
          </p>
        </div>
      </div>
    </Card>
  );
}

export function CardExamples() {
  const [multiple, setMultiple] = useState(true);
  return (
    <div className='flex flex-col gap-8'>
      <Card
        title='총평'
        body={
          <>
            문제를 발견하고 해결한 과정이 잘 드러납니다.{' '}
            <strong>개선 전후의 수치</strong>를 함께 제시하면 성과가 더
            분명해져요.
          </>
        }
      />
      <div className='grid gap-4 md:grid-cols-2'>
        <Card size='compact' title='지원 기업명' body='폴리오' />
        <Card size='compact' title='지원 직무명' body='프론트엔드 개발자' />
      </div>
      <Card title='강조 포인트'>
        <CardContent>
          {
            '1. 사용자가 이탈한 지점을 어떻게 찾았는지 설명해 주세요.\n2. 개선 전후의 가입 완료율을 비교해 주세요.'
          }
        </CardContent>
      </Card>
      <div className='flex flex-col gap-4'>
        <Toggle
          label='추천 유형 여러 개 보기'
          checked={multiple}
          onCheckedChange={setMultiple}
        />
        <div className='flex flex-col' style={{ gap: spacing.sm }}>
          <Card
            surface='elevated'
            heading='체계형(C)'
            body='자료를 일정한 기준에 따라 정리하고 정확하게 관리하는 일을 좋아합니다. 복잡한 프로젝트를 맡았을 때는 작업 순서를 정하고 진행 상황을 기록하며, 팀원이 같은 기준으로 일할 수 있도록 점검표를 만드는 데 강점을 보입니다.'
          />
          {multiple && (
            <Card
              surface='elevated'
              heading='탐구형(I)'
              body='자료를 분석하고 가설을 검증하는 과정을 즐깁니다.'
            />
          )}
        </div>
      </div>
      <ActivityCard
        title='세부 내용'
        original='가입 절차를 개선했습니다.'
        focus='회원 가입 단계를 5단계에서 3단계로 줄였습니다.'
        suggestion='가입 완료율이 얼마나 높아졌는지 수치로 보여 주세요.'
      />
      <ActivityCard
        title='역할'
        original='팀원들과 협업했습니다.'
        focus='디자이너와 함께 입력 오류를 표시하는 기준을 정했습니다.'
      />
    </div>
  );
}
