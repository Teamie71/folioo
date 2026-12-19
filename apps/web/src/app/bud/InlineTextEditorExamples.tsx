'use client';

import { useState, type ReactNode } from 'react';
import { ChevronLeftIcon, TrashIcon } from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import {
  Accordion,
  ActionButton,
  ConfirmModal,
  IconButton,
  InputField,
  InlineTextEditor,
  type InlineTextEditorMode,
  type InlineTextEditorProps,
  TextField,
} from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import * as styles from './TextFieldExamples.css';

type EditorLayout = Pick<InlineTextEditorProps, 'size' | 'width' | 'device'>;
type PreviewProps = {
  label: string;
  className?: string;
  initialValue: string;
  editExample?: boolean;
  maxLength?: number;
  children?: ReactNode;
} & EditorLayout;

function EditorPreview({
  label,
  className,
  initialValue,
  editExample,
  maxLength,
  children,
  ...layout
}: PreviewProps) {
  const [value, setValue] = useState(initialValue);
  const [mode, setMode] = useState<InlineTextEditorMode>('display');

  const editorProps: InlineTextEditorProps = {
    ...(layout.width === 'hug'
      ? { size: 'l', width: 'hug' }
      : { device: layout.device }),
    label,
    className,
    value,
    mode,
    maxLength,
    onModeChange: setMode,
    onSave: setValue,
  };

  return (
    <div className='flex min-w-0 flex-col gap-2'>
      <InlineTextEditor {...editorProps} />
      {children}
      {editExample && mode === 'display' && (
        <ActionButton
          size='s'
          variant='brandOutline'
          className='self-start'
          onClick={() => setMode('edit')}
        >
          편집 상태 열기
        </ActionButton>
      )}
    </div>
  );
}

const legacyProfileClassName = `w-full max-w-[33rem] px-7 py-6 ${radius['2xl']} ${styles.legacyProfile}`;
const legacyInlineClassName = `flex max-w-[24.5625rem] flex-col gap-2 [&>div]:contents [&_label]:sr-only [&_p]:order-1 [&_input]:min-h-[2.4375rem] [&_input]:px-[0.6875rem] [&_input]:py-[0.4375rem] [&_input]:[font:inherit] ${text.header.h5} ${styles.legacyField}`;

const longName = '일이삼사오육칠팔구십일이삼사오육칠팔구십일이삼사오';
const correctionTitle = '새로운 포트폴리오 첨삭';
const period = '진행 기간: 2023.09 ~ 2023.12 (4개월)';
const detailPrompt =
  '어떤 계기로 이 활동을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?';
const mobileDetailPrompt =
  '어떤 계기로 이 경험을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?';
const summaryPrompt = '문제해결 에피소드를 한 줄로 요약해 주세요.';
const problemPrompts = [
  '어떤 문제가 발생했으며, 이를 해결해야 했던 이유는 무엇인가요?',
  '문제의 원인은 무엇이었고, 어떤 방식으로 원인을 파악했나요?',
  '해결책을 도출한 과정과 구체적인 실행 방법은 무엇인가요?',
  '해결책 적용 후 나타난 결과와 그 검증 방법, 그리고 이 과정을 통해 배운 점은 무엇인가요?',
];

function ProfileEmail({ editing = false }: { editing?: boolean }) {
  return (
    <p
      className={`flex items-center gap-3 ${text.body.body2.regular} ${editing ? color.text.default : color.text.secondary}`}
    >
      <span
        aria-hidden='true'
        className={`size-5 shrink-0 ${radius.full} ${color.bg.unactive}`}
      />
      abcfolioo@gmail.com
    </p>
  );
}

function CorrectionTitlePreview({ result }: { result?: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [deleted, setDeleted] = useState(false);

  return (
    <>
      <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
        <IconButton
          size='s'
          aria-label='첨삭 목록으로 이동'
          icon={<ChevronLeftIcon />}
          onClick={() => {
            window.location.hash = 'search-field';
          }}
        />
        {deleted ? (
          <span role='status' className={text.body.body2.regular}>
            첨삭을 삭제했어요.
          </span>
        ) : (
          <EditorPreview
            label='첨삭 제목'
            initialValue={correctionTitle}
            size='l'
            width='hug'
            maxLength={20}
          />
        )}
        {result && !deleted && (
          <ActionButton
            size='s'
            variant='ghost'
            className='ml-auto gap-x-1'
            icon={
              <TrashIcon
                width={24}
                height={24}
                color='default'
                aria-hidden='true'
                focusable={false}
              />
            }
            onClick={() => setConfirm(true)}
          >
            <span className={text.body.body2.regular}>삭제</span>
          </ActionButton>
        )}
      </div>
      <ConfirmModal
        open={confirm}
        onOpenChange={setConfirm}
        title='이 첨삭을 정말 삭제하시겠습니까?'
        confirmLabel='삭제'
        onConfirm={() => setDeleted(true)}
      />
    </>
  );
}

function BareField({
  label,
  placeholder,
  typography = text.body.body2.regular,
}: {
  label: string;
  placeholder: string;
  typography?: string;
}) {
  return (
    <div className={typography}>
      <TextField.Input
        aria-label={label}
        placeholder={placeholder}
        className='[font:inherit]'
      />
    </div>
  );
}

function ActivityContent({
  heading,
  children,
  padding = 'p-4',
}: {
  heading: string;
  children: ReactNode;
  padding?: string;
}) {
  return (
    <div className='flex min-w-0 flex-col gap-2'>
      <p className={text.body.body2.semibold}>{heading}</p>
      <div
        className={`flex flex-col gap-2 border ${padding} ${radius.lg} ${color.border.placeholder}`}
      >
        {children}
      </div>
    </div>
  );
}

function MapField({
  label,
  placeholder,
  initialValue,
  width,
  preview,
}: {
  label: string;
  placeholder?: string;
  initialValue?: string;
  width: string;
  preview?: 'hover' | 'edit';
}) {
  return (
    <div
      className={`box-border max-w-full self-start border px-[0.6875rem] py-[0.4375rem] ${radius.md} ${color.border.divider} ${color.bg.default} ${styles.mapBlock} ${preview ? styles.mapBlockState[preview] : ''}`}
      style={{ inlineSize: width }}
    >
      <TextField.Input
        aria-label={label}
        placeholder={placeholder}
        defaultValue={initialValue}
        className='w-full'
      />
    </div>
  );
}

export function InlineTextEditorExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Mode · Size · Width · Device'>
        <Card title='M · Fixed · PC'>
          <EditorPreview
            label='PC 이름'
            initialValue='김폴리오'
            maxLength={25}
            editExample
          />
        </Card>
        <Card title='M · Fixed · 모바일'>
          <div className='max-w-[18.5rem]'>
            <EditorPreview
              label='모바일 이름'
              initialValue='김폴리오'
              device='mobile'
              maxLength={25}
              editExample
            />
          </div>
        </Card>
        <Card title='L · Hug · PC'>
          <EditorPreview
            label='짧은 제목'
            initialValue='김폴리오'
            size='l'
            width='hug'
            maxLength={20}
            editExample
          />
        </Card>
      </Grid>

      <Grid title='프로필 이름 · PC와 모바일'>
        <Card title='PC 프로필 모달 · 표시'>
          <EditorPreview
            label='프로필 이름'
            initialValue={longName}
            maxLength={25}
          >
            <ProfileEmail />
          </EditorPreview>
        </Card>
        <Card title='PC 프로필 모달 · 편집'>
          <EditorPreview
            className={styles.profileModalNameEditor}
            label='프로필 이름'
            initialValue={longName}
            maxLength={25}
            editExample
          />
        </Card>
        <Card title='PC 이전 시안 · 표시'>
          <div className={legacyProfileClassName}>
            <EditorPreview
              label='프로필 이름'
              initialValue={longName}
              maxLength={25}
            >
              <ProfileEmail />
            </EditorPreview>
          </div>
        </Card>
        <Card title='PC 이전 시안 · 편집'>
          <div className={legacyProfileClassName}>
            <EditorPreview
              label='프로필 이름'
              initialValue='이름이름이름'
              maxLength={25}
              editExample
            >
              <ProfileEmail editing />
            </EditorPreview>
          </div>
        </Card>
        <Card title='모바일 · 표시'>
          <div className='max-w-[18.5rem]'>
            <EditorPreview
              label='프로필 이름'
              device='mobile'
              initialValue='김수진'
              maxLength={25}
            />
          </div>
        </Card>
        <Card title='모바일 · 긴 이름 줄바꿈'>
          <div className='max-w-[18.5rem]'>
            <EditorPreview
              label='프로필 이름'
              device='mobile'
              initialValue={longName}
              maxLength={25}
            />
          </div>
        </Card>
        <Card title='모바일 · 편집'>
          <div className='max-w-[18.5rem]'>
            <EditorPreview
              label='프로필 이름'
              device='mobile'
              initialValue={longName.slice(0, 15)}
              maxLength={25}
              editExample
            />
          </div>
        </Card>
      </Grid>

      <Grid title='첨삭 제목 · 경험 활동명'>
        <Card title='첨삭 진행 중'>
          <CorrectionTitlePreview />
        </Card>
        <Card title='첨삭 결과'>
          <CorrectionTitlePreview result />
        </Card>
        <Card title='경험 리스트 헤더 · 활동명'>
          <p className={text.header.h5}>새로운 활동 1</p>
        </Card>
      </Grid>

      <Grid title='경험 리스트 활동 본문 · Bare'>
        <Card title='문제해결 템플릿 블록' wide>
          <ActivityContent heading='문제해결'>
            <BareField
              label='문제해결 요약'
              placeholder={`1. ${summaryPrompt}`}
              typography={text.textfield}
            />
            <ul className='flex flex-col pl-6'>
              {problemPrompts.map((prompt) => (
                <li key={prompt} className='flex gap-2'>
                  <span aria-hidden='true' className={color.text.placeholder}>
                    •
                  </span>
                  <BareField
                    label={prompt}
                    placeholder={prompt}
                    typography={text.textfield}
                  />
                </li>
              ))}
            </ul>
          </ActivityContent>
        </Card>
        <Card title='빈 블록 안내'>
          <ActivityContent
            heading='상세정보'
            padding='min-h-[5.125rem] px-[0.3125rem] py-[0.9375rem]'
          >
            <div className={`px-1 ${radius.sm} ${color.bg.secondary}`}>
              <BareField
                label='상세정보 템플릿'
                placeholder={`• ${detailPrompt}`}
              />
            </div>
          </ActivityContent>
        </Card>
        <Card title='드롭다운 · 빈 본문'>
          <Accordion
            appearance='plain'
            plainLayout='activity'
            defaultValue='content'
            headingLevel={6}
            items={[
              {
                value: 'content',
                title: '본문',
                content: (
                  <div
                    className={`px-1 ${radius.sm} ${color.bg.secondary} opacity-50 focus-within:opacity-100`}
                  >
                    <BareField
                      label='활동 본문'
                      placeholder='내용을 입력해주세요.'
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </Grid>

      <Grid title='경험 맵 활동 본문 · 맵 뷰 블럭'>
        <Card title='기본'>
          <MapField label='진행 기간' initialValue={period} width='15.5rem' />
        </Card>
        <Card title='호버'>
          <MapField
            label='진행 기간'
            initialValue={period}
            width='15.5rem'
            preview='hover'
          />
        </Card>
        <Card title='편집'>
          <MapField
            label='진행 기간'
            initialValue={period}
            width='15.8125rem'
            preview='edit'
          />
        </Card>
        <Card title='빈 본문'>
          <MapField
            label='활동 본문'
            placeholder='내용을 입력해 주세요.'
            width='9rem'
          />
        </Card>
        <Card title='빈 활동명'>
          <MapField
            label='활동명'
            placeholder='활동명을 입력해 주세요.'
            width='9.75rem'
          />
        </Card>
      </Grid>

      <Grid title='경험 활동 본문 · 모바일'>
        <Card title='리스트 빈 블록 안내'>
          <div
            className={`max-w-[20.5rem] border p-4 ${radius.lg} ${color.border.placeholder}`}
          >
            <BareField
              label='모바일 리스트 활동 계기'
              placeholder={`• ${detailPrompt}`}
            />
          </div>
        </Card>
        <Card title='맵 블럭 · 활동 계기'>
          <MapField
            label='모바일 맵 활동 계기'
            placeholder={mobileDetailPrompt}
            width='29.125rem'
          />
        </Card>
        <Card title='맵 블럭 · 문제해결'>
          <MapField
            label='모바일 맵 문제해결'
            placeholder={summaryPrompt}
            width='16.4375rem'
          />
        </Card>
      </Grid>

      <Grid title='이전 가이드 · Inline Text Editor'>
        <Card title='Default'>
          <p className={text.header.h5}>텍스트</p>
        </Card>
        <Card title='Focus'>
          <InputField
            className={legacyInlineClassName}
            label='편집 중인 텍스트'
            defaultValue='텍스트 수정 중'
            required={false}
          />
        </Card>
        <Card title='Error'>
          <InputField
            className={legacyInlineClassName}
            label='오류가 있는 텍스트'
            defaultValue='텍스트 수정 중'
            required={false}
            state='invalid'
            errorMessage='오류 메세지'
          />
        </Card>
      </Grid>
    </div>
  );
}
