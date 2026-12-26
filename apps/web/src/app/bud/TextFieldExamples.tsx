'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  FilePicker,
  type FilePickerError,
  type FilePickerHandle,
} from '@/components/bud/Files/FilePicker';
import { PlusIcon } from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import {
  ActionButton,
  Checkbox,
  ConfirmModal,
  FileItem,
  InlineNotice,
  InlineTextEditor,
  Spinner,
  Stepper,
  Tabs,
  TextField,
} from '@bud-design/ui';
import { TextFieldAgentExamples } from './TextFieldAgentExamples';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import * as styles from './TextFieldExamples.css';
import {
  correctionFileErrors,
  correctionFilePolicy,
  validateCorrectionPdfSelection,
} from './fileExamplePolicies';

const jd = {
  label: 'Job Description',
  description:
    'JD는 채용공고에 명시된 직무 설명서로, 주로 담당할 업무, 자격요건, 우대사항 등이 포함돼요.',
  placeholder: '채용공고의 JD를 복사 후 붙여넣기 해주세요.',
};

const emphasis = {
  label: '강조 포인트',
  description:
    '기업 분석 정보를 바탕으로, 이번 서류에서 강조하고 싶은 역량이나 기술 등이 있다면 작성해주세요.',
};

const applicationResults = [
  {
    label: jd.label,
    minHeight: '22rem',
    labelGap: 'gap-y-5',
    paragraphLengths: [10, 794],
  },
  {
    label: '기업 분석 정보',
    minHeight: '17.125rem',
    labelGap: 'gap-y-5',
    paragraphLengths: [10, 589],
  },
  {
    label: emphasis.label,
    minHeight: '10.625rem',
    labelGap: 'gap-y-[1.0625rem]',
    paragraphLengths: [10, 220, 70],
  },
];

function FeedbackOther({
  placeholder,
  className,
}: {
  placeholder: string;
  className: string;
}) {
  const [selected, setSelected] = useState(false);
  const labelId = useId();

  return (
    <div className='flex min-w-0 items-baseline gap-2'>
      <Checkbox
        shape='square'
        className='shrink-0'
        label={<span id={labelId}>기타:</span>}
        checked={selected}
        onCheckedChange={setSelected}
      />
      <TextField
        className={className}
        appearance='line'
        aria-labelledby={labelId}
        placeholder={placeholder}
        maxLength={200}
        required={selected}
        onFocus={() => setSelected(true)}
        onChange={() => setSelected(true)}
      />
    </div>
  );
}

function FeedbackResponse({
  question,
  placeholder,
}: {
  question: string;
  placeholder: string;
}) {
  const questionId = useId();

  return (
    <div className='flex max-w-[64.75rem] flex-col gap-7'>
      <p id={questionId} className={text.header.h5}>
        {question}
      </p>
      <TextField
        showLabel={false}
        aria-labelledby={questionId}
        className='ms-5'
        placeholder={placeholder}
        required={false}
        maxLength={500}
      />
    </div>
  );
}

const pdfContentLayout = 'min-h-[24.6875rem] px-4 py-6 md:px-9';
const jobDescriptionLayout = 'max-w-[66rem]';

const pdfSections = ['상세정보', '담당업무', '문제해결', '배운 점'] as const;
const pdfSteps = ['지원 정보', '포트폴리오 업로드', '기업 분석', '첨삭 결과'];
const sampleBullet = '내용'.repeat(24);

function PdfBullets({
  section,
  limit,
  initialBullets,
}: {
  section: string;
  limit: number;
  initialBullets: readonly string[];
}) {
  const [bullets, setBullets] = useState(initialBullets);
  const inputs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const pendingFocus = useRef<{ index: number; caret: number } | null>(null);
  useLayoutEffect(() => {
    const focus = pendingFocus.current;
    if (!focus) return;

    pendingFocus.current = null;
    const input = inputs.current[focus.index];
    input?.focus();
    input?.setSelectionRange(focus.caret, focus.caret);
  }, [bullets]);

  function replaceBullets(
    index: number,
    count: number,
    replacement: string[],
    focus: { index: number; caret: number },
  ) {
    pendingFocus.current = focus;
    setBullets((current) => [
      ...current.slice(0, index),
      ...replacement,
      ...current.slice(index + count),
    ]);
  }

  const length = bullets.reduce((sum, bullet) => sum + bullet.length, 0);
  const captionColor = length > limit ? color.text.error : color.text.secondary;

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${pdfContentLayout}`}>
      <ul className='flex flex-1 flex-col gap-2'>
        {bullets.map((bullet, index) => (
          <li key={index} className='flex items-start gap-2'>
            <span aria-hidden='true'>•</span>
            <div className={`min-w-0 flex-1 ${text.body.body2.regular}`}>
              <TextField.Input
                ref={(input) => {
                  inputs.current[index] = input;
                }}
                aria-label={`${section} 불릿 ${index + 1}`}
                placeholder='내용을 입력하세요.'
                value={bullet}
                onChange={(event) => {
                  const nextValue = event.currentTarget.value;
                  setBullets((current) =>
                    current.map((value, position) =>
                      position === index ? nextValue : value,
                    ),
                  );
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229)
                    return;
                  const { selectionStart, selectionEnd } = event.currentTarget;
                  const next = bullets[index + 1];
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    if (event.repeat) return;
                    replaceBullets(
                      index,
                      1,
                      [
                        bullet.slice(0, selectionStart),
                        bullet.slice(selectionEnd),
                      ],
                      { index: index + 1, caret: 0 },
                    );
                  } else if (
                    event.key === 'Backspace' &&
                    bullet === '' &&
                    bullets.length > 1
                  ) {
                    event.preventDefault();
                    if (event.repeat) return;
                    const previous = Math.max(0, index - 1);
                    replaceBullets(index, 1, [], {
                      index: previous,
                      caret: index > 0 ? bullets[previous].length : 0,
                    });
                  } else if (
                    event.key === 'Delete' &&
                    selectionStart === bullet.length &&
                    selectionEnd === bullet.length &&
                    next !== undefined
                  ) {
                    if (event.repeat) return;
                    event.preventDefault();
                    event.stopPropagation();
                    replaceBullets(index, 2, [bullet + next], {
                      index,
                      caret: bullet.length,
                    });
                  } else if (
                    event.key === 'ArrowUp' ||
                    event.key === 'ArrowDown'
                  ) {
                    if (event.repeat) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const offset = event.key === 'ArrowUp' ? -1 : 1;
                    inputs.current[index + offset]?.focus();
                  }
                }}
                onPaste={(event) => {
                  const lines = event.clipboardData
                    .getData('text')
                    .split(/\r\n|[\r\n]/);
                  if (lines.length === 1) return;
                  event.preventDefault();

                  const { selectionStart, selectionEnd } = event.currentTarget;
                  const lastIndex = lines.length - 1;
                  lines[0] = bullet.slice(0, selectionStart) + lines[0];
                  lines[lastIndex] += bullet.slice(selectionEnd);
                  replaceBullets(index, 1, lines, {
                    index: index + lastIndex,
                    caret: lines[lastIndex].length,
                  });
                }}
                className='[font:inherit]'
              />
            </div>
          </li>
        ))}
      </ul>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <ActionButton
          size='s'
          variant='ghost'
          icon={<PlusIcon />}
          onClick={() => setBullets((current) => [...current, ''])}
        >
          불릿 추가
        </ActionButton>
        <span className={`${text.caption.caption1.regular} ${captionColor}`}>
          {length} / {limit}
        </span>
      </div>
    </div>
  );
}

function PdfActivityEditor({
  streaming = false,
  showExtractedText = false,
}: {
  streaming?: boolean;
  showExtractedText?: boolean;
}) {
  const activities = streaming ? ['활동 B'] : ['활동 A', '활동 B', '활동 C'];

  return (
    <div className='relative max-w-[66rem] min-w-0'>
      <Tabs
        aria-label='PDF 활동'
        appearance='activity'
        className='max-sm:[&>div:first-child_[role=tab]]:px-3'
        defaultValue='활동 B'
        items={activities.map((activity) => ({
          value: activity,
          label: activity,
          panel: (
            <Tabs
              aria-label={`${activity} 항목`}
              appearance='category'
              className={`overflow-hidden rounded-ss-none border [&_[role=tab]]:box-border [&_[role=tab]]:h-12 [&_[role=tab]]:w-[5.25rem] [&_[role=tab]]:px-1 md:[&_[role=tab]]:w-[7.5rem] [&>[role=tablist]]:self-stretch [&>[role=tablist]]:border-e [&>[role=tablist]]:[border-inline-end-color:inherit] ${radius['2xl']} ${color.border.divider} ${styles.pdfPanel} ${streaming ? styles.pdfStreaming : ''}`}
              items={pdfSections.map((section) => ({
                value: section,
                label: section,
                panel: streaming ? (
                  <div
                    className={`flex min-w-0 items-end justify-end ${pdfContentLayout}`}
                  >
                    <span
                      className={`${text.caption.caption1.regular} ${color.text.secondary}`}
                    >
                      0 / 400
                    </span>
                  </div>
                ) : (
                  <PdfBullets
                    section={section}
                    limit={section === '상세정보' ? 300 : 400}
                    initialBullets={
                      showExtractedText &&
                      activity === '활동 B' &&
                      section === '상세정보'
                        ? Array.from({ length: 6 }, () => sampleBullet)
                        : ['']
                    }
                  />
                ),
              }))}
            />
          ),
        }))}
      />
      {streaming && (
        <Spinner
          className='absolute start-[10.75rem] top-4'
          size='button'
          aria-label='PDF 텍스트 추출 중'
        />
      )}
    </div>
  );
}

function PdfTitle() {
  const [title, setTitle] = useState('새로운 포트폴리오 첨삭');

  return (
    <InlineTextEditor
      label='PDF 첨삭 제목'
      className={styles.pdfActionsOnHover}
      size='l'
      width='hug'
      value={title}
      maxLength={20}
      onSave={setTitle}
    />
  );
}

function PdfSelection() {
  const errorId = useId();
  const [fileName, setFileName] = useState<string>();
  const [fileError, setFileError] = useState<FilePickerError>();
  const [showExtractedText, setShowExtractedText] = useState(true);
  const [removeOpen, setRemoveOpen] = useState(false);
  const picker = useRef<FilePickerHandle>(null);
  const fileSurface = useRef<HTMLDivElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const extractedPanel = useRef<HTMLDivElement>(null);
  const selection = useRef(0);
  const moveFocus = useRef(false);
  const extractionComplete = Boolean(fileName && showExtractedText);

  useLayoutEffect(() => {
    if (extractionComplete) {
      extractedPanel.current?.focus({ preventScroll: true });
      return;
    }

    if (!fileName || !moveFocus.current) return;
    moveFocus.current = false;
    removeButton.current?.focus({ preventScroll: true });
  }, [extractionComplete, fileName]);

  useEffect(() => {
    if (removeOpen || fileName || !moveFocus.current) return;
    moveFocus.current = false;
    picker.current?.focus();
  }, [fileName, removeOpen]);

  function reject(error: FilePickerError) {
    selection.current += 1;
    setFileError(error);
  }

  async function selectPdf(files: File[]) {
    const [file] = files;
    if (!file) return;

    const attempt = ++selection.current;
    const error = await validateCorrectionPdfSelection(files);
    if (attempt !== selection.current) return;

    setFileError(error ?? undefined);
    if (!error) {
      const surface = fileSurface.current;
      moveFocus.current =
        surface?.contains(surface.ownerDocument.activeElement) ?? false;
      setFileName(file.name);
      setShowExtractedText(false);
    }
  }

  return (
    <div className='flex max-w-[66rem] min-w-0 flex-col gap-6'>
      <PdfTitle />
      <Stepper steps={pdfSteps} currentStep={2} />
      {!extractionComplete && (
        <section className='flex flex-col gap-3'>
          <h6 className={text.header.h5}>
            PDF 포트폴리오 업로드 <span className={color.text.error}>*</span>
          </h6>
          {fileError && (
            <InlineNotice
              id={errorId}
              appearance='text'
              size='m'
              message={correctionFileErrors[fileError]}
            />
          )}
          <div
            className={`grid min-h-[13.625rem] gap-4 border p-4 sm:grid-cols-2 ${radius.xl} ${styles.uploadPanel} ${color.border.divider}`}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              const files = Array.from(event.dataTransfer.files);
              if (!files.length) return;
              if (fileName) reject('too_many');
              else void selectPdf(files);
            }}
          >
            <div className='flex flex-col items-start justify-center gap-6 md:ps-10'>
              <p className={text.caption.caption1.regular}>
                업로드하신 포트폴리오 파일의 텍스트를 추출하여 첨삭을 진행해요.
                <br />
                최대 10MB의 파일, 최대 4개의 활동 첨삭이 가능해요.
              </p>
              <ActionButton
                size='l'
                variant='primary'
                disabled={!fileName}
                onClick={() => setShowExtractedText(true)}
              >
                텍스트 추출하기
              </ActionButton>
            </div>
            <div
              ref={fileSurface}
              className='w-full max-w-[29.75rem] min-w-0 sm:justify-self-end'
            >
              {fileName ? (
                <FileItem
                  appearance='Tile'
                  className={styles.pdfActionsOnHover}
                  fileName={fileName}
                  removeButtonRef={removeButton}
                  showRemove
                  onRemove={() => setRemoveOpen(true)}
                />
              ) : (
                <FilePicker
                  ref={picker}
                  appearance='Area'
                  policy={correctionFilePolicy}
                  aria-describedby={fileError ? errorId : undefined}
                  onFilesSelect={selectPdf}
                  onValidationError={reject}
                />
              )}
            </div>
          </div>
        </section>
      )}
      <div ref={extractedPanel} tabIndex={-1} className='flex flex-col gap-6'>
        <PdfEditorHeading />
        <PdfActivityEditor
          key={String(showExtractedText)}
          showExtractedText={showExtractedText}
        />
      </div>
      <ConfirmModal
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        title='이 파일을 정말 삭제하시겠습니까?'
        confirmLabel='삭제'
        confirmButtonColor='default'
        onConfirm={() => {
          selection.current += 1;
          moveFocus.current = true;
          setFileName(undefined);
          setFileError(undefined);
          setShowExtractedText(false);
        }}
      />
    </div>
  );
}

function PdfEditorHeading() {
  return (
    <div className='flex flex-col gap-2'>
      <h6 className={text.header.h5}>PDF 포트폴리오 텍스트 정리</h6>
      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        업로드하신 파일을 AI가 구조화하여 정리했어요. 잘못된 부분이나 추가하실
        부분이 있다면 수정해주세요.
        <br />
        삭제한 영역은 복원되지 않고, 자기소개 페이지는 첨삭되지 않아요.
      </p>
    </div>
  );
}

export function TextFieldExamples() {
  const withdrawalLabelId = useId();

  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Box · Line'>
        <Card title='Box · 기본'>
          <TextField {...jd} maxLength={1000} />
        </Card>
        <Card title='Box · 입력된 값'>
          <TextField
            {...jd}
            value='채용공고의 직무 설명을 입력한 내용'
            showValue
          />
        </Card>
        <Card title='Box · 미입력 오류'>
          <TextField
            {...jd}
            maxLength={1000}
            state='invalid'
            errorMessage='Job Description을 입력해주세요.'
          />
        </Card>
        <Card title='Line'>
          <TextField
            appearance='line'
            className='max-w-[31.25rem]'
            aria-label={jd.label}
            placeholder={jd.placeholder}
          />
        </Card>
      </Grid>

      <Grid title='첨삭 지원 정보'>
        <Card title='채용 공고 JD' wide>
          <TextField
            {...jd}
            className={jobDescriptionLayout}
            minHeight='23.625rem'
            maxLength={1000}
          />
        </Card>
        <Card title='채용 공고 JD · 미입력 오류 이전 시안' wide>
          <TextField
            {...jd}
            className={`${jobDescriptionLayout} ${styles.previousJdInvalidField}`}
            minHeight='23.625rem'
            maxLength={1000}
            state='invalid'
            errorMessage='Job Description을 입력해주세요.'
          />
        </Card>
        <Card title='강조 포인트' wide>
          <TextField
            {...emphasis}
            className={jobDescriptionLayout}
            maxLength={200}
            required={false}
          />
        </Card>
      </Grid>

      <Grid title='첨삭 결과 · 지원 정보'>
        {applicationResults.map(
          ({ label, minHeight, labelGap, paragraphLengths }) => (
            <Card key={label} title={label} wide>
              <TextField
                label={label}
                className={`w-full max-w-[80rem] ${labelGap}`}
                showDescription={false}
                required={false}
                minHeight={minHeight}
                value={paragraphLengths
                  .map((length) =>
                    '일이삼사오육칠팔구십'
                      .repeat(Math.ceil(length / 10))
                      .slice(0, length),
                  )
                  .join('\n')}
                showValue
              />
            </Card>
          ),
        )}
      </Grid>

      <Grid title='피드백 · 탈퇴 사유'>
        <Card title='서술형 답변 · 이유' wide>
          <FeedbackResponse
            question='2-1. 그렇게 답변하신 주된 이유는 무엇인가요?'
            placeholder='이유를 자유롭게 입력해 주세요.'
          />
        </Card>
        <Card title='서술형 답변 · 의견' wide>
          <FeedbackResponse
            question='3-1. 위에서 선택한 내용에 대해 조금만 더 자세히 설명해주세요.'
            placeholder='의견을 자유롭게 입력해 주세요.'
          />
        </Card>
        <Card title='기타 경로' wide>
          <FeedbackOther
            placeholder='기타 경로를 입력해 주세요.'
            className='w-[31.25rem]'
          />
        </Card>
        <Card title='기타 의견' wide>
          <FeedbackOther
            placeholder='기타 의견을 입력해 주세요.'
            className='w-[36.25rem]'
          />
        </Card>
        <Card title='탈퇴 · 기타 사유' wide>
          <p id={withdrawalLabelId} className={text.body.body2.regular}>
            기타
          </p>
          <TextField
            showLabel={false}
            className={`max-w-[64.25rem] [&>textarea]:[border-radius:inherit] ${radius.md} ${styles.withdrawalField}`}
            aria-labelledby={withdrawalLabelId}
            placeholder='이유를 알려주세요.'
            required={false}
            minHeight='6rem'
          />
        </Card>
      </Grid>

      <Grid title='첨삭 PDF 불릿'>
        <Card title='포트폴리오 선택 · 300자 기준' wide>
          <PdfSelection />
        </Card>
        <Card title='텍스트 추출 스트리밍 · 0 / 400' wide>
          <PdfEditorHeading />
          <PdfActivityEditor streaming />
        </Card>
      </Grid>

      <div id='agent-field' className='scroll-mt-[2rem]'>
        <TextFieldAgentExamples />
      </div>
    </div>
  );
}
