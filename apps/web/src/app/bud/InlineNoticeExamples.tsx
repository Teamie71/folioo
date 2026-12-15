'use client';

import { useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { InlineNotice } from '@/components/bud/Alert/InlineNotice';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { LightbulbIcon } from '@/components/bud/Icons';

type PdfErrorKind = null | 'too_large' | 'too_many';

const PDF_ERROR_MESSAGES: Record<Exclude<PdfErrorKind, null>, string> = {
  too_large: '최대 10MB의 PDF 파일만 업로드 가능해요.',
  too_many: 'PDF 파일은 1개만 업로드할 수 있어요.',
};

export function InlineNoticeExamples() {
  const [pdfError, setPdfError] = useState<PdfErrorKind>('too_large');
  const [companyName, setCompanyName] = useState('');
  const [analysisText, setAnalysisText] = useState('');
  const [showFormErrors, setShowFormErrors] = useState(true);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const companyError = showFormErrors && companyName.trim() === '';
  const analysisError = showFormErrors && analysisText.trim() === '';

  return (
    <div className='flex flex-col gap-6'>
      {/* 1. Callout · Info */}
      <div
        className={`flex flex-col gap-4 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            Callout · Info (영역 안내)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            모바일 헤더(`bg/secondary`) 안쪽에서는 기본 흰
            면(`surface=&quot;default&quot;`), 흰 페이지 위에서는 연보라
            면(`surface=&quot;secondary&quot;`)을 사용합니다.
          </p>
        </div>

        <div className='grid gap-4 md:grid-cols-2'>
          {/* 모바일 첨삭 PC 전용 안내 (Figma 14888:761) */}
          <div className='flex flex-col gap-2'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              모바일 첨삭 PC 전용 안내 · surface=&quot;default&quot;
            </span>
            <div
              className={`flex max-w-[22.5rem] flex-col gap-4 ${radius.md} ${color.bg.secondary}`}
              style={{
                paddingInline: vars.spacing.md,
                paddingBlock: vars.spacing.xl,
              }}
            >
              <p
                className={`${text.caption.caption1.regular} ${color.text.secondary}`}
              >
                지원하는 포지션에 딱 맞는 서류를 만들 수 있도록,
                <br />
                AI 컨설턴트가 포트폴리오를 첨삭해드려요.
              </p>
              <InlineNotice message='새로운 포트폴리오 첨삭은 PC에서만 할 수 있어요.' />
            </div>
          </div>

          {/* 흰 페이지 위 연보라 Callout + 아이콘·액션 조합 */}
          <div className='flex flex-col gap-2'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              흰 배경 위 안내 · surface=&quot;secondary&quot; · icon · action
            </span>
            <div className='flex flex-col gap-3'>
              <InlineNotice
                surface='secondary'
                message='새로운 경험 정리는 PC에서만 할 수 있어요.'
              />
              <InlineNotice
                surface='secondary'
                icon={<LightbulbIcon color='primary' />}
                message='PC 환경에서 이어서 작성할 수 있어요.'
                action={{
                  label: '안내 보기',
                  onClick: () => setLastAction('Callout 액션 클릭: 안내 보기'),
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Text · Error (m · 16px) — PDF 업로드 오류 */}
      <div
        className={`flex flex-col gap-4 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            Text · Error · size=&quot;m&quot; (16px · PDF 용량 · 개수 오류)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            제목 아래 8px 간격(`spacing.xs`)에 `body/body2/regular`로
            표시합니다. 정상 파일을 선택하거나 원인이 제거되면 오류를 지웁니다.
          </p>
        </div>

        <div className='flex flex-wrap gap-2'>
          <ActionButton
            size='s'
            variant={pdfError === 'too_large' ? 'primary' : 'neutralOutline'}
            onClick={() => setPdfError('too_large')}
          >
            10MB 초과 오류
          </ActionButton>
          <ActionButton
            size='s'
            variant={pdfError === 'too_many' ? 'primary' : 'neutralOutline'}
            onClick={() => setPdfError('too_many')}
          >
            파일 개수 초과
          </ActionButton>
          <ActionButton
            size='s'
            variant={pdfError === null ? 'primary' : 'neutralOutline'}
            onClick={() => setPdfError(null)}
          >
            정상 상태
          </ActionButton>
        </div>

        <div
          className={`flex flex-col border p-5 ${radius.lg} ${color.border.divider} ${color.bg.subtle}`}
          style={{ gap: vars.spacing.xs }}
        >
          <div className='flex items-center gap-1'>
            <span className={`${text.header.h5} ${color.text.default}`}>
              PDF 포트폴리오 업로드
            </span>
            <span className={`${text.header.h5} ${color.text.error}`}>*</span>
          </div>
          {pdfError && (
            <InlineNotice
              id='bud-pdf-upload-error'
              appearance='text'
              message={PDF_ERROR_MESSAGES[pdfError]}
            />
          )}
          {!pdfError && (
            <p
              className={`${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              제목.pdf (2.4MB) · 정상 업로드 상태입니다.
            </p>
          )}
        </div>

        <div className='flex flex-col gap-2 pt-1'>
          <span
            className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
          >
            showIcon · action 조합 (16px ErrorIcon + 밑줄 TextButton)
          </span>
          <InlineNotice
            appearance='text'
            showIcon
            message='최대 10MB의 PDF 파일만 업로드 가능해요.'
            action={{
              label: '다시 선택',
              onClick: () => setLastAction('Text Error 액션 클릭: 다시 선택'),
            }}
          />
        </div>
      </div>

      {/* 3. Text · Error (s · 14px) — JD · 기업 분석 폼 입력 오류 */}
      <div
        className={`flex flex-col gap-4 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            Text · Error · size=&quot;s&quot; (14px · JD · 기업 분석 폼 오류)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            입력 라벨 옆 또는 설명 아래 8px 간격(`spacing.xs`)에
            `caption/caption1/regular`로 표시합니다. 내용을 입력하면 오류가
            사라집니다.
          </p>
        </div>

        <div className='flex flex-wrap gap-2'>
          <ActionButton
            size='s'
            variant='neutralOutline'
            onClick={() => {
              setCompanyName('');
              setAnalysisText('');
              setShowFormErrors(true);
            }}
          >
            미입력 오류 다시 보기
          </ActionButton>
        </div>

        <div className='grid gap-6 md:grid-cols-2'>
          {/* 지원 기업명: 라벨 옆 인라인 오류 (Figma 14915:4993) */}
          <div className='flex flex-col' style={{ gap: vars.spacing.sm }}>
            <div
              className='flex flex-wrap items-center'
              style={{
                columnGap: vars.spacing.xs,
                rowGap: vars.spacing['2xs'],
              }}
            >
              <label
                htmlFor='bud-inline-company'
                className={`inline-flex items-center gap-1 ${text.header.h5} ${color.text.default}`}
              >
                지원 기업명
                <span className={color.text.error}>*</span>
              </label>
              {companyError && (
                <InlineNotice
                  id='bud-inline-company-error'
                  appearance='text'
                  size='s'
                  message='지원 기업명을 입력해주세요.'
                />
              )}
            </div>
            <input
              id='bud-inline-company'
              type='text'
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              aria-invalid={companyError}
              aria-describedby={
                companyError ? 'bud-inline-company-error' : undefined
              }
              placeholder='기업명을 입력해주세요.'
              className={`h-12 w-full border px-5 outline-none ${radius.md} ${text.body.body2.regular} ${color.bg.default} ${color.text.default} ${color.border.placeholder}`}
            />
          </div>

          {/* 기업 분석 정보: 설명 아래 오류 (Figma 14915:5022) */}
          <div className='flex flex-col' style={{ gap: vars.spacing.xs }}>
            <label
              htmlFor='bud-inline-analysis'
              className={`inline-flex items-center gap-1 ${text.header.h5} ${color.text.default}`}
            >
              기업 분석 정보
              <span className={color.text.error}>*</span>
            </label>
            <p
              className={`${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              지원 정보를 바탕으로 AI 컨설턴트가 기업 분석 정보를 생성했어요.
            </p>
            {analysisError && (
              <InlineNotice
                id='bud-inline-analysis-error'
                appearance='text'
                size='s'
                message='기업 분석 정보를 입력해주세요.'
              />
            )}
            <textarea
              id='bud-inline-analysis'
              rows={2}
              value={analysisText}
              onChange={(event) => setAnalysisText(event.target.value)}
              aria-invalid={analysisError}
              aria-describedby={
                analysisError ? 'bud-inline-analysis-error' : undefined
              }
              placeholder='기업 분석 정보를 입력해주세요.'
              className={`w-full resize-none border px-5 py-3 outline-none ${radius.md} ${text.body.body2.regular} ${color.bg.default} ${color.text.default} ${color.border.placeholder}`}
            />
          </div>
        </div>
      </div>

      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        마지막 액션: {lastAction ?? '없음'}
      </p>
    </div>
  );
}
