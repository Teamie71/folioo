'use client';

import { useState } from 'react';
import { text, vars } from '@bud-design/tokens';
import { TextButton } from '@/components/bud/Button/TextButton';
import { Card, CardContent } from '@/components/bud/Card/Card';
import { RichText } from '@/components/bud/Content/RichText';
import { Tabs } from '@/components/bud/Select/Tabs';
import { Toggle } from '@/components/bud/Select/Toggle';

import { CardCompositions } from './CardCompositions';

const options = [
  { value: 'reduce', label: '축소 또는 제외' },
  { value: 'emphasize', label: '구체화하여 강조' },
] as const;

const { spacing, color } = vars;

const activities = [
  {
    title: '세부 내용',
    original: '가입 절차를 개선했습니다.',
    focus: '회원 가입 단계를 5단계에서 3단계로 줄였습니다.',
    suggestion: '가입 완료율이 얼마나 높아졌는지 수치로 보여 주세요.',
  },
  {
    title: '역할',
    original: '팀원들과 협업했습니다.',
    focus: '디자이너와 함께 입력 오류를 표시하는 기준을 정했습니다.',
  },
  {
    title: '문제 해결',
    original: '오류가 여러 번 발생했습니다.',
    focus:
      '이탈 로그를 분석해 인증 실패 시 입력값이 사라지는 문제를 발견하고 임시 저장을 도입했습니다.',
    suggestion: '로그 분석으로 원인을 좁힌 과정을 구체적으로 설명해 주세요.',
  },
  { title: '배운 점' },
];

function ActivityCard({
  title,
  original,
  focus,
  suggestion,
}: (typeof activities)[number]) {
  const [mode, setMode] = useState<'reduce' | 'emphasize'>(
    original ? 'reduce' : 'emphasize',
  );
  const reduce = mode === 'reduce';
  const target = reduce ? original : suggestion && focus;
  const empty = `flex flex-1 items-center justify-center text-center ${text.body.body2.regular}`;
  return (
    <Card title={title}>
      <div
        className='grid min-h-[15.375rem] min-w-0 md:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)]'
        style={{
          gap: spacing['2xl'],
          paddingBlock: spacing['2xl'],
          paddingInline: `calc(${spacing.xl} + ${spacing['2xs']})`,
        }}
      >
        {original ? (
          <RichText
            markdown={`${original} ${focus}`}
            headingLevel={5}
            annotations={target ? [{ text: target, type: mode }] : []}
          />
        ) : (
          <p className={empty} style={{ color: color.text.secondary }}>
            첨삭할 내용이 존재하지 않아요.
          </p>
        )}
        <div
          aria-hidden
          className='h-px md:h-auto'
          style={{ backgroundColor: color.border.divider }}
        />
        <div className='flex min-w-0 flex-col gap-9'>
          <Toggle
            appearance='pill'
            aria-label={`${title} 첨삭 유형`}
            options={options}
            value={mode}
            onValueChange={setMode}
          />
          <div aria-live='polite' className='flex flex-1'>
            {target ? (
              <ol className={`list-decimal ps-6 ${text.textfield}`}>
                <li>
                  {reduce
                    ? '첫 문장을 줄이고 구체적인 행동부터 시작해 보세요.'
                    : suggestion}
                </li>
              </ol>
            ) : (
              <p className={empty} style={{ color: color.text.secondary }}>
                해당하는 첨삭 가이드가 존재하지 않아요.
              </p>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

function MarkdownCard({
  title,
  markdown,
}: {
  title: string;
  markdown: string;
}) {
  return (
    <Card title={title}>
      <CardContent>
        <div className='whitespace-normal'>
          <RichText markdown={markdown} headingLevel={5} />
        </div>
      </CardContent>
    </Card>
  );
}

function ReviewExamples() {
  return (
    <Tabs
      aria-label='첨삭 결과 카드'
      items={[
        {
          value: 'summary',
          label: '총평',
          panel: (
            <div className='pt-6'>
              <MarkdownCard
                title='총평'
                markdown={
                  '가입 과정에서 사용자가 이탈하는 원인을 찾고 개선한 경험이 잘 드러납니다. 특히 **회원 가입 단계를 5단계에서 3단계로 줄인 과정**이 구체적입니다.\n\n다음 두 가지를 보완하면 지원 직무와의 연관성이 더 분명해집니다.\n\n1. 이탈 로그에서 발견한 문제와 해결 방법을 연결해 주세요.\n2. 배포 전후의 가입 완료율과 측정 기간을 함께 적어 주세요.\n\n팀이 함께 내린 결정과 직접 구현한 기능을 구분하면 프로젝트에서 맡은 역할을 더 쉽게 파악할 수 있습니다.'
                }
              />
            </div>
          ),
        },
        {
          value: 'application',
          label: '지원 정보',
          panel: (
            <div className='flex flex-col gap-6 pt-6'>
              <div className='grid gap-4 md:grid-cols-2'>
                <Card size='compact' title='지원 기업명' body='삼성 SDI' />
                <Card
                  size='compact'
                  title='지원 직무명'
                  body='프론트엔드 개발자'
                />
              </div>
              <MarkdownCard
                title='JD'
                markdown={
                  '**주요 업무**\n- 데이터 시각화 대시보드 개발\n- 공통 UI 컴포넌트 설계 및 유지보수'
                }
              />
              <MarkdownCard
                title='기업 분석 정보'
                markdown={
                  '**직무와 연결할 경험**\n복잡한 데이터를 사용자가 이해하기 쉽게 정리한 사례를 소개해 보세요. 여러 부서와 지표의 정의를 맞춘 경험도 좋습니다.'
                }
              />
              <Card
                title='강조 포인트'
                body={
                  '1. 사용자가 이탈한 지점을 어떻게 찾았는지 설명해 주세요.\n2. 개선 전후의 가입 완료율을 비교해 주세요.'
                }
              />
            </div>
          ),
        },
        {
          value: 'activity',
          label: '활동 상세',
          panel: (
            <div className='flex flex-col gap-8 pt-6'>
              {activities.map((activity) => (
                <ActivityCard key={activity.title} {...activity} />
              ))}
            </div>
          ),
        },
      ]}
    />
  );
}

export function CardExamples() {
  const [multiple, setMultiple] = useState(true);
  return (
    <div className='flex min-w-0 flex-col gap-8'>
      <nav aria-label='Card 사례 바로가기' className='flex flex-wrap gap-4'>
        <TextButton href='#card-panels' color='secondary' underline>
          정보 패널
        </TextButton>
        <TextButton href='#card-review' color='secondary' underline>
          첨삭 결과
        </TextButton>
        <TextButton href='#card-activities' color='secondary' underline>
          원문과 의견
        </TextButton>
        <TextButton href='#card-results' color='secondary' underline>
          추천 결과
        </TextButton>
        <TextButton href='#card-landing' color='secondary' underline>
          랜딩
        </TextButton>
        <TextButton href='#card-prompts' color='secondary' underline>
          프롬프트
        </TextButton>
        <TextButton href='#card-experience' color='secondary' underline>
          경험 정리
        </TextButton>
      </nav>
      <h4 id='card-panels' className={text.header.h5}>
        정보 패널 · 기본형과 Compact
      </h4>
      <div className='grid items-start gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'>
        <Card
          title='총평'
          body='고객 문의를 유형별로 정리해 반복 문의를 줄인 과정이 잘 드러납니다. 분석한 문의 건수와 개선 전후의 수치를 함께 제시하면 성과가 더 분명해집니다.'
        />
        <Card size='compact' title='지원 기업명' body='삼성 SDI' />
      </div>
      <h4 id='card-review' className={text.header.h5}>
        첨삭 결과 · 총평, 지원 정보, 활동 상세
      </h4>
      <ReviewExamples />
      <h4 id='card-activities' className={text.header.h5}>
        활동 상세 · 원문과 의견
      </h4>
      <ActivityCard
        title='상세정보'
        original='고객 지원 업무를 맡았습니다.'
        focus='고객 문의 200건을 분석해 자주 묻는 질문을 정리했고, 반복 문의를 30% 줄였습니다.'
        suggestion='분석 기간과 문의 유형을 나눈 기준을 설명해 주세요.'
      />
      <h4 className={text.header.h5}>활동 상세 · 첨삭 없음</h4>
      <ActivityCard title='배운 점' />
      <h4 id='card-results' className={text.header.h5}>
        추천 결과 · Holland 흥미 유형
      </h4>
      <div className='flex flex-col gap-4'>
        <Toggle
          label='추천 유형 여러 개 보기'
          checked={multiple}
          onCheckedChange={setMultiple}
        />
        <div
          className='flex max-w-[20.5rem] flex-col'
          style={{ gap: spacing.sm }}
        >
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
      <CardCompositions />
    </div>
  );
}
