'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ChevronLeftIcon, TrashIcon } from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import {
  ActionButton,
  ConfirmModal,
  IconButton,
  InputField,
  InlineTextEditor,
  type InlineTextEditorProps,
} from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import { ExperienceTextExamples } from './ExperienceTextExamples';
import * as styles from './TextFieldExamples.css';

type EditorLayout = Pick<
  InlineTextEditorProps,
  'size' | 'width' | 'device' | 'editButton'
>;
type PreviewProps = {
  label: string;
  className?: string;
  initialValue: string;
  maxLength?: number;
  preserveDisplayHeight?: boolean;
  children?: ReactNode;
} & EditorLayout;

function EditorPreview({
  label,
  className,
  initialValue,
  maxLength,
  preserveDisplayHeight = false,
  children,
  ...layout
}: PreviewProps) {
  const [value, setValue] = useState(initialValue);
  const preview = useRef<HTMLDivElement>(null);
  const [displayHeight, setDisplayHeight] = useState<number>();

  const editorProps: InlineTextEditorProps = {
    ...(layout.width === 'hug'
      ? { size: 'l', width: 'hug' }
      : { device: layout.device }),
    label,
    className,
    editButton: layout.editButton,
    value,
    maxLength,
    onModeChange: preserveDisplayHeight
      ? (mode) => {
          setDisplayHeight(
            mode === 'edit'
              ? preview.current?.getBoundingClientRect().height
              : undefined,
          );
        }
      : undefined,
    onSave: setValue,
  };

  return (
    <div
      ref={preview}
      className='flex min-w-0 flex-col gap-2'
      style={{ minHeight: displayHeight }}
    >
      <InlineTextEditor {...editorProps} />
      {children}
    </div>
  );
}

const legacyProfileClassName = `w-full max-w-[33rem] px-7 py-6 ${radius['2xl']} ${styles.legacyProfile}`;
const legacyInlineClassName = `flex max-w-[24.5625rem] flex-col gap-2 [&>div]:contents [&_label]:sr-only [&_p]:order-1 [&_input]:min-h-[2.4375rem] [&_input]:px-[0.6875rem] [&_input]:py-[0.4375rem] [&_input]:[font:inherit] ${text.header.h5} ${styles.legacyField}`;

const longName = '일이삼사오육칠팔구십일이삼사오육칠팔구십일이삼사오';
const correctionTitle = '새로운 포트폴리오 첨삭';

function ProfileEmail({ editing = false }: { editing?: boolean }) {
  return (
    <p
      className={`flex items-center gap-3 ${styles.profileEmail} ${text.body.body2.regular} ${editing ? color.text.default : color.text.secondary}`}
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

export function InlineTextEditorExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Mode · Size · Width · Device'>
        <Card title='M · Fixed · PC'>
          <EditorPreview
            label='PC 이름'
            editButton='always'
            initialValue='김폴리오'
            maxLength={25}
          />
        </Card>
        <Card title='M · Fixed · 모바일'>
          <div className='max-w-[18.5rem]'>
            <EditorPreview
              label='모바일 이름'
              editButton='always'
              initialValue='김폴리오'
              device='mobile'
              maxLength={25}
              preserveDisplayHeight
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
          />
        </Card>
      </Grid>

      <Grid title='프로필 이름 · PC와 모바일'>
        <Card title='PC 프로필 모달 · 표시'>
          <EditorPreview
            className={styles.profileModalNameEditor}
            label='프로필 이름'
            editButton='always'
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
            editButton='always'
            initialValue={longName}
            maxLength={25}
          >
            <ProfileEmail editing />
          </EditorPreview>
        </Card>
        <Card title='PC 이전 시안 · 표시'>
          <div className={legacyProfileClassName}>
            <EditorPreview
              label='프로필 이름'
              editButton='always'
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
              editButton='always'
              initialValue='이름이름이름'
              maxLength={25}
            >
              <ProfileEmail editing />
            </EditorPreview>
          </div>
        </Card>
        <Card title='모바일 · 표시'>
          <div className='max-w-[18.5rem]'>
            <EditorPreview
              label='프로필 이름'
              editButton='always'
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
              editButton='always'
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
              editButton='always'
              device='mobile'
              initialValue={longName.slice(0, 15)}
              maxLength={25}
            />
          </div>
        </Card>
      </Grid>

      <Grid title='첨삭 제목'>
        <Card title='첨삭 진행 중'>
          <CorrectionTitlePreview />
        </Card>
        <Card title='첨삭 결과'>
          <CorrectionTitlePreview result />
        </Card>
      </Grid>

      <ExperienceTextExamples />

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
