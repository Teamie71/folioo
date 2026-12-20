'use client';

import { useRef, useState } from 'react';
import { FileUploadIcon, PlusIcon } from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import {
  ActionButton,
  Checkbox,
  InlineTextEditor,
  Spinner,
  Stepper,
  Tabs,
  TextField,
} from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import * as styles from './TextFieldExamples.css';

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
  { label: jd.label, minHeight: '22rem', paragraphLengths: [10, 794] },
  {
    label: '기업 분석 정보',
    minHeight: '17.125rem',
    paragraphLengths: [10, 589],
  },
  {
    label: emphasis.label,
    minHeight: '10.625rem',
    paragraphLengths: [10, 220, 90],
  },
];

function FeedbackOther({ placeholder }: { placeholder: string }) {
  const [selected, setSelected] = useState(false);

  return (
    <div className='flex flex-wrap items-baseline gap-3'>
      <Checkbox
        shape='square'
        label='기타:'
        checked={selected}
        onCheckedChange={setSelected}
      />
      <TextField
        className='min-w-[10rem] flex-1'
        appearance='line'
        aria-label={placeholder}
        placeholder={placeholder}
        required={selected}
        onFocus={() => setSelected(true)}
        onChange={() => setSelected(true)}
      />
    </div>
  );
}

const pdfContentLayout = 'min-h-[24.6875rem] px-4 py-6 md:px-9';
const jobDescriptionLayout = 'max-w-[66rem]';
const feedbackResponseLayout =
  'max-w-[64.75rem] gap-y-7 [&_textarea]:ms-5 [&_textarea]:w-[calc(100%-1.25rem)]';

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
  const length = bullets.reduce((sum, bullet) => sum + bullet.length, 0);
  const captionColor = length > limit ? color.text.error : color.text.secondary;

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${pdfContentLayout}`}>
      <ul className='flex flex-1 flex-col gap-2'>
        {bullets.map((bullet, index) => (
          <li key={index} className='flex items-start gap-2'>
            <span aria-hidden='true'>•</span>
            <div className={`min-w-0 flex-1 ${text.textfield}`}>
              <TextField.Input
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
      size='l'
      width='hug'
      value={title}
      onSave={setTitle}
    />
  );
}

function PdfSelection() {
  const picker = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>();
  const [showExtractedText, setShowExtractedText] = useState(true);

  return (
    <div className='flex max-w-[66rem] min-w-0 flex-col gap-6'>
      <PdfTitle />
      <Stepper steps={pdfSteps} currentStep={2} />
      <section className='flex flex-col gap-3'>
        <h6 className={text.header.h5}>
          PDF 포트폴리오 업로드 <span className={color.text.error}>*</span>
        </h6>
        <div
          className={`grid min-h-[13.625rem] gap-4 border p-4 sm:grid-cols-2 ${radius.xl} ${styles.uploadPanel} ${color.border.divider}`}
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
            className={`flex min-w-0 flex-col gap-2 ${color.border.primary} ${radius.md}`}
          >
            <input
              ref={picker}
              hidden
              type='file'
              accept='application/pdf,.pdf'
              onChange={(event) => {
                const nextFile = event.currentTarget.files?.[0];
                if (nextFile) {
                  setFileName(nextFile.name);
                  setShowExtractedText(false);
                }
              }}
            />
            <ActionButton
              size='s'
              variant='neutralOutline'
              width='fill'
              className='min-h-44 [border-radius:inherit] [border-color:inherit]'
              onClick={() => picker.current?.click()}
            >
              <span
                className={`flex flex-col items-center gap-2 ${text.caption.caption1.regular} ${color.text.secondary}`}
              >
                <FileUploadIcon
                  color='default'
                  aria-hidden='true'
                  focusable={false}
                />
                {fileName ? 'PDF 파일 변경' : '클릭하여 파일을 업로드하세요.'}
              </span>
            </ActionButton>
            {fileName && (
              <span
                className={`wrap-anywhere ${text.caption.caption1.regular}`}
              >
                {fileName}
              </span>
            )}
          </div>
        </div>
      </section>
      <PdfEditorHeading />
      <PdfActivityEditor
        key={String(showExtractedText)}
        showExtractedText={showExtractedText}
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
  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Box · Line'>
        <Card title='Box · 기본'>
          <TextField {...jd} />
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
          />
        </Card>
        <Card title='채용 공고 JD · 미입력 오류 이전 시안' wide>
          <TextField
            {...jd}
            className={jobDescriptionLayout}
            minHeight='23.625rem'
            state='invalid'
            errorMessage='Job Description을 입력해주세요.'
          />
        </Card>
        <Card title='강조 포인트' wide>
          <TextField
            {...emphasis}
            className={jobDescriptionLayout}
            required={false}
          />
        </Card>
      </Grid>

      <Grid title='첨삭 결과 · 지원 정보'>
        {applicationResults.map(({ label, minHeight, paragraphLengths }) => (
          <Card key={label} title={label} wide>
            <TextField
              label={label}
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
        ))}
      </Grid>

      <Grid title='피드백 · 탈퇴 사유'>
        <Card title='서술형 답변 · 이유' wide>
          <TextField
            label='2-1. 그렇게 답변하신 주된 이유는 무엇인가요?'
            placeholder='이유를 자유롭게 입력해 주세요.'
            required={false}
            className={feedbackResponseLayout}
          />
        </Card>
        <Card title='서술형 답변 · 의견' wide>
          <TextField
            label='3-1. 위에서 선택한 내용에 대해 조금만 더 자세히 설명해주세요.'
            placeholder='의견을 자유롭게 입력해 주세요.'
            required={false}
            className={feedbackResponseLayout}
          />
        </Card>
        <Card title='기타 경로'>
          <FeedbackOther placeholder='기타 경로를 입력해 주세요.' />
        </Card>
        <Card title='기타 의견'>
          <FeedbackOther placeholder='기타 의견을 입력해 주세요.' />
        </Card>
        <Card title='탈퇴 · 기타 사유' wide>
          <TextField
            showLabel={false}
            className={`max-w-[64.25rem] [&>textarea]:[border-radius:inherit] ${radius.md} ${styles.withdrawalField}`}
            aria-label='탈퇴 기타 사유'
            placeholder='이유를 알려주세요.'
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
    </div>
  );
}
