'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { color as colorClass, radius, text, vars } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { Card, CardContent } from '@/components/bud/Card/Card';
import { RichText } from '@/components/bud/Content/RichText';
import { FileItem } from '@/components/bud/Files/FileItem';
import {
  CheckIcon,
  ChevronRightIcon,
  CopyIcon,
  InfoCircleIcon,
} from '@/components/bud/Icons';
import { Dialog } from '@/components/bud/Modal/Dialog';
import { Checkbox } from '@/components/bud/Select/Checkbox';
import { Tabs } from '@/components/bud/Select/Tabs';
import { Toggle } from '@/components/bud/Select/Toggle';
import * as styles from './CardExamples.css';
import { TypeTraitsContent } from './ShowcaseDialogContent';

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
    <Card surface='outline' title={title}>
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
    <Card surface='outline' title={title}>
      <CardContent>
        <div className='whitespace-normal'>
          <RichText markdown={markdown} headingLevel={5} />
        </div>
      </CardContent>
    </Card>
  );
}

export function CardReviewExamples() {
  const review = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const panels =
      review.current?.querySelectorAll<HTMLElement>('[role="tabpanel"]');
    panels?.forEach((panel) => {
      panel.tabIndex = -1;
    });
  }, []);

  return (
    <div ref={review}>
      <Tabs
        aria-label='첨삭 결과 카드'
        className={styles.reviewTabs}
        items={[
          {
            value: 'summary',
            label: '총평',
            panel: (
              <Card surface='elevated' className={styles.reviewPanel}>
                <div className={styles.reviewPanelContent}>
                  <MarkdownCard
                    title='총평'
                    markdown={
                      '가입 과정에서 사용자가 이탈하는 원인을 찾고 개선한 경험이 잘 드러납니다. 특히 **회원 가입 단계를 5단계에서 3단계로 줄인 과정**이 구체적입니다.\n\n다음 두 가지를 보완하면 지원 직무와의 연관성이 더 분명해집니다.\n\n1. 이탈 로그에서 발견한 문제와 해결 방법을 연결해 주세요.\n2. 배포 전후의 가입 완료율과 측정 기간을 함께 적어 주세요.\n\n팀이 함께 내린 결정과 직접 구현한 기능을 구분하면 프로젝트에서 맡은 역할을 더 쉽게 파악할 수 있습니다.'
                    }
                  />
                </div>
              </Card>
            ),
          },
          {
            value: 'application',
            label: '지원 정보',
            panel: (
              <Card surface='elevated' className={styles.reviewPanel}>
                <div
                  className={`${styles.reviewPanelContent} flex flex-col gap-6`}
                >
                  <div className='grid gap-4 md:grid-cols-2'>
                    <Card
                      surface='outline'
                      size='compact'
                      title='지원 기업명'
                      body='삼성 SDI'
                    />
                    <Card
                      surface='outline'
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
                    surface='outline'
                    title='강조 포인트'
                    body={
                      '1. 사용자가 이탈한 지점을 어떻게 찾았는지 설명해 주세요.\n2. 개선 전후의 가입 완료율을 비교해 주세요.'
                    }
                  />
                </div>
              </Card>
            ),
          },
          {
            value: 'activity',
            label: '활동 상세',
            panel: (
              <Card surface='elevated' className={styles.reviewPanel}>
                <div
                  className={`${styles.reviewPanelContent} flex flex-col gap-8`}
                >
                  {activities.map((activity) => (
                    <ActivityCard key={activity.title} {...activity} />
                  ))}
                </div>
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}

export function CardExamples() {
  return (
    <div
      id='card-panels'
      className='grid scroll-mt-8 items-start gap-6 md:grid-cols-2'
    >
      <div className='grid min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>Outline · Default</h4>
        <Card
          surface='outline'
          title='총평'
          body='성과를 수치로 표현해 보세요.'
        />
      </div>
      <div className='grid min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>Outline · Compact</h4>
        <Card
          surface='outline'
          size='compact'
          title='지원 기업명'
          body='삼성 SDI'
        />
      </div>
      <div className='grid w-full max-w-[20.5rem] min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>Elevated · Default</h4>
        <Card
          surface='elevated'
          heading='체계형(C)'
          body='자료를 정리하는 일을 좋아합니다.'
        />
      </div>
      <div className='grid w-full max-w-[25rem] min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>Bubble</h4>
        <div
          className={`flex justify-end border p-5 ${radius.lg} ${colorClass.border.divider} ${colorClass.bg.subtle}`}
        >
          <Card
            surface='bubble'
            body='말풍선 좌우 spacing-sm(12) 최대 넓이(320)'
          />
        </div>
      </div>
      <div className='grid w-full max-w-[22.5rem] min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>Inset</h4>
        <Card
          surface='inset'
          heading='어떤 경험을 정리할까요?'
          body='여러 개의 경험을 선택할 수 있어요.'
        />
      </div>
    </div>
  );
}

export function CardActivityExamples() {
  return (
    <div className='grid min-w-0 gap-6'>
      <div className='grid min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>첨삭 있음 · 원문과 의견</h4>
        <ActivityCard
          title='상세정보'
          original='고객 지원 업무를 맡았습니다.'
          focus='고객 문의 200건을 분석해 자주 묻는 질문을 정리했고, 반복 문의를 30% 줄였습니다.'
          suggestion='분석 기간과 문의 유형을 나눈 기준을 설명해 주세요.'
        />
      </div>
      <div className='grid min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>첨삭 없음</h4>
        <ActivityCard title='배운 점' />
      </div>
    </div>
  );
}

export function CardHollandExamples() {
  const [open, setOpen] = useState(false);

  return (
    <div className='flex w-full max-w-[20.5rem] flex-col gap-4'>
      <ActionButton
        size='xs'
        variant='neutralOutline'
        className='self-end'
        icon={<InfoCircleIcon aria-hidden focusable={false} />}
        aria-haspopup='dialog'
        onClick={() => setOpen(true)}
      >
        전체 유형 보기
      </ActionButton>
      <Card
        surface='elevated'
        heading='체계형(C)'
        body='정해진 원칙과 계획에 따라 자료를 기록, 정리, 조직하는 일을 좋아하고 체계적인 작업환경에서 사무적, 계산적 능력을 발휘하는 활동에 흥미가 있어요.'
      />
      <Dialog
        open={open}
        onOpenChange={setOpen}
        layout='type-traits'
        title='전체 유형별 특성'
      >
        <TypeTraitsContent />
      </Dialog>
    </div>
  );
}

const experienceOptions = [
  '사용자 문의 200건 분석 및 안내 개선',
  '디자인 시스템 컴포넌트 토큰 통합',
  '온보딩 설문 문항 초안 정리',
  '주간 스프린트 회고 프로세스 도입',
] as const;

const activityOptions = [
  '교내 IT 동아리 기획팀',
  '디자인 시스템 구축 프로젝트',
  '스타트업 여름 인턴십',
  '졸업 전시 운영위원회',
] as const;

export function CardAgentExamples() {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null)
        window.clearTimeout(copyTimerRef.current);
    };
  }, []);
  const [multiSelected, setMultiSelected] = useState<readonly string[]>([
    experienceOptions[1],
    experienceOptions[2],
  ]);
  const [singleSelected, setSingleSelected] = useState<string | null>(
    activityOptions[1],
  );
  const [submitting, setSubmitting] = useState<'multi' | 'single' | null>(null);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);

  function toggleMulti(option: string, checked: boolean) {
    setMultiSelected((prev) =>
      checked ? [...prev, option] : prev.filter((item) => item !== option),
    );
  }

  function submitQuestion(kind: 'multi' | 'single', note: string) {
    setSubmitting(kind);
    window.setTimeout(() => {
      setSubmitting(null);
      setSubmittedNote(note);
    }, 600);
  }

  return (
    <div className='flex flex-wrap items-start gap-8'>
      <div className='grid w-full max-w-[25rem] min-w-0 gap-3'>
        <h4 className={text.body.body2.semibold}>
          사용자 말풍선 · Bubble (Default · Hover 복사 · 카카오톡 · 파일 첨부)
        </h4>
        <div
          className={`flex flex-col items-end border p-5 ${radius.lg} ${colorClass.border.divider} ${colorClass.bg.subtle}`}
          style={{ gap: spacing['2xl'] }}
        >
          <Card
            surface='bubble'
            body='고객 문의 200건을 분석해서 자주 묻는 질문을 정리했어.'
          />
          <div className='group relative flex flex-col items-end'>
            <Card
              surface='bubble'
              body='반복 문의가 30% 줄어든 결과도 같이 정리해줘.'
            />
            <div
              className={`absolute top-full right-0 z-10 flex items-center pt-1 transition-opacity ${
                copied
                  ? 'pointer-events-auto opacity-100'
                  : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100'
              }`}
            >
              <span className='sr-only' role='status' aria-live='polite'>
                {copied ? '복사되었어요.' : ''}
              </span>
              <IconButton
                size='s'
                surface='transparent'
                tone='muted'
                hoverTone='strong'
                aria-label={copied ? '복사 완료' : '메시지 복사'}
                icon={
                  copied ? (
                    <CheckIcon aria-hidden focusable={false} />
                  ) : (
                    <CopyIcon aria-hidden focusable={false} />
                  )
                }
                onClick={() => {
                  setCopied(true);
                  if (copyTimerRef.current !== null)
                    window.clearTimeout(copyTimerRef.current);
                  copyTimerRef.current = window.setTimeout(
                    () => setCopied(false),
                    2000,
                  );
                }}
              />
            </div>
          </div>
          <Card
            surface='bubble'
            body='오늘 발표한 디자인 시스템 토큰 정리 내용 저장해줘.'
            footer='카카오톡에서 전송'
          />
          <div className='flex flex-col items-end gap-2'>
            <FileItem fileName='포트폴리오_초안.pdf' fileSize='1.2 MB' />
            <Card
              surface='bubble'
              body='이 파일에서 핵심 성과만 뽑아서 정리해줘.'
            />
          </div>
        </div>
      </div>

      <div className='grid min-w-0 flex-1 gap-3'>
        <h4 className={text.body.body2.semibold}>
          경험 선택 질문 카드 · Inset (복수 선택 · 단일 선택[보류])
        </h4>
        <div
          className={`flex flex-wrap items-start gap-6 border p-6 ${radius.lg} ${colorClass.border.divider} ${colorClass.bg.subtle}`}
        >
          <div className='flex w-full max-w-[22.5rem] flex-col gap-2'>
            <span
              className={`${text.caption.caption2} ${colorClass.text.secondary}`}
            >
              복수 선택
            </span>
            <Card surface='inset' className='w-full'>
              <div className='flex flex-col gap-5 px-5 py-4'>
                <div className='flex flex-col gap-0.5'>
                  <p
                    className={`whitespace-pre-line ${text.body.body2.semibold}`}
                  >
                    {
                      '여러 개의 경험을 찾았어요.\n어떤 경험을 {활동명}에 정리할까요?'
                    }
                  </p>
                  <p
                    className={`${text.caption.caption1.regular} ${colorClass.text.secondary}`}
                  >
                    여러 개의 경험을 선택할 수 있어요.
                  </p>
                </div>
                <div className='flex items-end justify-between gap-3'>
                  <div className='flex min-w-0 flex-col gap-2'>
                    {experienceOptions.map((option) => (
                      <Checkbox
                        key={option}
                        size='compact'
                        label={option}
                        checked={multiSelected.includes(option)}
                        onCheckedChange={(checked) =>
                          toggleMulti(option, checked)
                        }
                      />
                    ))}
                  </div>
                  <ActionButton
                    size='xs'
                    variant='neutralOutline'
                    className='shrink-0'
                    disabled={multiSelected.length === 0}
                    loading={submitting === 'multi'}
                    icon={<ChevronRightIcon aria-hidden focusable={false} />}
                    iconPosition='trailing'
                    onClick={() =>
                      submitQuestion(
                        'multi',
                        `복수 선택 완료: ${multiSelected.length}개 경험`,
                      )
                    }
                  >
                    완료
                  </ActionButton>
                </div>
              </div>
            </Card>
          </div>

          <div className='flex w-full max-w-[22.5rem] flex-col gap-2'>
            <span
              className={`${text.caption.caption2} ${colorClass.text.secondary}`}
            >
              단일 선택 · 보류(미정)
            </span>
            <Card surface='inset' className='w-full'>
              <div className='flex flex-col gap-5 px-5 py-4'>
                <div className='flex flex-col gap-0.5'>
                  <p
                    className={`whitespace-pre-line ${text.body.body2.semibold}`}
                  >
                    {
                      '남은 경험은 어디에 정리할까요?\n원하시는 {활동명}을 선택해주세요.'
                    }
                  </p>
                  <p
                    className={`${text.caption.caption1.regular} ${colorClass.text.secondary}`}
                  >
                    하나의 활동만 선택할 수 있어요.
                  </p>
                </div>
                <div className='flex items-end justify-between gap-3'>
                  <div className='flex min-w-0 flex-col gap-2'>
                    {activityOptions.map((option) => (
                      <Checkbox
                        key={option}
                        size='compact'
                        label={option}
                        checked={singleSelected === option}
                        onCheckedChange={(checked) =>
                          setSingleSelected(checked ? option : null)
                        }
                      />
                    ))}
                  </div>
                  <ActionButton
                    size='xs'
                    variant='neutralOutline'
                    className='shrink-0'
                    disabled={singleSelected === null}
                    loading={submitting === 'single'}
                    icon={<ChevronRightIcon aria-hidden focusable={false} />}
                    iconPosition='trailing'
                    onClick={() =>
                      submitQuestion(
                        'single',
                        `단일 선택 완료: ${singleSelected}`,
                      )
                    }
                  >
                    완료
                  </ActionButton>
                </div>
              </div>
            </Card>
          </div>
        </div>
        {submittedNote && (
          <p
            aria-live='polite'
            className={`${text.caption.caption1.regular} ${colorClass.text.secondary}`}
          >
            {submittedNote}
          </p>
        )}
      </div>
    </div>
  );
}
