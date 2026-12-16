'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { IconButton } from '@/components/bud/Button/IconButton';
import { TextButton } from '@/components/bud/Button/TextButton';
import { FileItem } from '@/components/bud/Files/FileItem';
import {
  FilePicker,
  validateFileSelection,
  type FilePickerError,
  type FilePickerHandle,
} from '@/components/bud/Files/FilePicker';
import { ChatSendArrowIcon } from '@/components/bud/Icons';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import {
  fileExampleCell,
  fileExampleGrid,
  fileExampleHeading,
  fileExamplePanel,
} from './fileExampleLayout';
import {
  correctionFileErrors,
  correctionFilePolicy,
} from './fileExamplePolicies';

const draftName = '팀 프로젝트 사용자 조사 및 결과 발표 자료.pdf';
const portfolioName = '프로젝트 경험과 결과를 정리한 2026년 포트폴리오.pdf';

async function isPdf(file: File) {
  if (!file.name.toLowerCase().endsWith('.pdf')) return false;
  if (file.type && file.type !== 'application/pdf') return false;

  try {
    return (await file.slice(0, 5).text()) === '%PDF-';
  } catch {
    return false;
  }
}

export function CorrectionPdfExample({
  initiallySelected = false,
}: {
  initiallySelected?: boolean;
}) {
  const [fileName, setFileName] = useState<string | null>(
    initiallySelected ? portfolioName : null,
  );
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<FilePickerError>();
  const picker = useRef<FilePickerHandle>(null);
  const selection = useRef(0);
  const restorePickerFocus = useRef(false);
  const errorId = useId();

  useEffect(() => {
    if (fileName !== null || open || !restorePickerFocus.current) return;
    restorePickerFocus.current = false;
    picker.current?.focus();
  }, [fileName, open]);

  function reject(reason: FilePickerError) {
    selection.current += 1;
    setError(reason);
  }

  async function select(files: File[]) {
    const attempt = ++selection.current;
    const validationError = validateFileSelection(files, correctionFilePolicy);
    const file = files[0];
    if (!file) return;

    const reason =
      validationError ?? ((await isPdf(file)) ? null : 'invalid_type');
    if (attempt !== selection.current) return;

    setError(reason ?? undefined);
    if (!reason) setFileName(file.name);
  }

  return (
    <div
      className={`${fileExamplePanel} ${fileExampleCell} grid gap-[1rem]`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        event.preventDefault();
        const files = Array.from(event.dataTransfer.files);
        if (files.length === 0) return;
        if (fileName) reject('too_many');
        else void select(files);
      }}
    >
      <div className={fileExampleHeading}>
        <h3 className={text.body.body2.semibold}>
          {initiallySelected
            ? 'Tile · 제거 확인'
            : '첨삭 PDF 업로드 · 선택 및 드롭'}
        </h3>
        {error && (
          <p
            id={errorId}
            role='alert'
            className={`${text.caption.caption1.regular} ${color.text.error}`}
            style={{ marginTop: vars.spacing.xs }}
          >
            {correctionFileErrors[error]}
          </p>
        )}
      </div>
      {!initiallySelected && (
        <p className={`${text.caption.caption1.regular} ${color.text.default}`}>
          최대 {correctionFilePolicy.maxSizeBytes / 1024 ** 2}MB의 PDF 1개에서
          최대 4개의 활동을 첨삭할 수 있어요.
        </p>
      )}
      <div className='w-full max-w-[29.75rem]'>
        {fileName === null ? (
          <FilePicker
            ref={picker}
            policy={correctionFilePolicy}
            aria-describedby={error ? errorId : undefined}
            onFilesSelect={select}
            onValidationError={reject}
          />
        ) : (
          <FileItem
            appearance='Tile'
            fileName={fileName}
            showRemove
            onRemove={() => setOpen(true)}
          />
        )}
      </div>
      {!initiallySelected && (
        <div className='flex flex-wrap gap-[1rem]'>
          <TextButton onClick={() => reject('invalid_type')}>
            형식 오류 보기
          </TextButton>
          <TextButton onClick={() => reject('too_large')}>
            용량 오류 보기
          </TextButton>
          <TextButton onClick={() => reject('too_many')}>
            개수 오류 보기
          </TextButton>
        </div>
      )}
      <ConfirmModal
        open={open}
        onOpenChange={setOpen}
        title='이 파일을 정말 삭제하시겠습니까?'
        confirmLabel='삭제'
        confirmButtonColor='default'
        onConfirm={() => {
          restorePickerFocus.current = true;
          selection.current += 1;
          setError(undefined);
          setFileName(null);
        }}
      />
    </div>
  );
}

type AgentFileState =
  'draft' | 'removed' | 'ticketFailed' | 'sent' | 'responseFailed';

function AgentFileItemExample() {
  const [state, setState] = useState<AgentFileState>('draft');
  const [hasStoredSize, setHasStoredSize] = useState(true);
  const hasDraft = state === 'draft' || state === 'ticketFailed';
  const hasSentAttachment = state === 'sent' || state === 'responseFailed';

  return (
    <section className={fileExamplePanel}>
      <h3 className={`${fileExampleCell} ${text.body.body2.semibold}`}>
        에이전트 첨부 전송
      </h3>
      <div
        className={`${fileExampleGrid} border-t ${color.border.divider} md:grid-cols-2`}
      >
        <div className={fileExampleCell}>
          <h4
            className={`${text.caption.caption1.semibold} ${fileExampleHeading}`}
          >
            입력창 · 전송 전
          </h4>
          <div
            className={`mt-4 flex w-full max-w-[22.5rem] flex-col ${radius['2xl']} ${color.bg.default}`}
            style={{
              gap: vars.spacing.xs,
              padding: vars.spacing.sm,
              boxShadow:
                '0 1px 4px ' +
                vars.shadowColor.default +
                ', inset 0 2px 4px ' +
                vars.shadowColor.chatInner,
            }}
          >
            {hasDraft && (
              <FileItem
                fileName={draftName}
                fileSize='1.2 MB'
                showRemove
                onRemove={() => setState('removed')}
              />
            )}
            <div className='flex items-center justify-between gap-2'>
              <p className={`${text.body.body2.regular} ${color.text.default}`}>
                첨부 파일에서 경험을 정리해줘.
              </p>
              <IconButton
                preset='send'
                icon={<ChatSendArrowIcon color='inverse' />}
                aria-label='예시 첨부 전송'
                disabled={!hasDraft}
                onClick={() => setState('sent')}
              />
            </div>
          </div>
          {(hasDraft || state === 'removed') && (
            <div className='mt-3 flex flex-wrap gap-3'>
              {hasDraft && (
                <TextButton onClick={() => setState('ticketFailed')}>
                  티켓 발급 실패 보기
                </TextButton>
              )}
              {state === 'removed' && (
                <TextButton onClick={() => setState('draft')}>
                  예시 첨부 복원
                </TextButton>
              )}
            </div>
          )}
          {state === 'ticketFailed' && (
            <p
              role='status'
              className={`${text.caption.caption1.regular} ${color.text.error} mt-2`}
            >
              전송 준비에 실패했어요. 첨부 파일을 유지했어요.
            </p>
          )}
        </div>
        <div className={fileExampleCell}>
          <h4
            className={`${text.caption.caption1.semibold} ${fileExampleHeading}`}
          >
            대화 · 보낸 첨부
          </h4>
          {hasSentAttachment && (
            <div className='mt-4 grid gap-3'>
              <FileItem
                fileName={draftName}
                fileSize={hasStoredSize ? '1.2 MB' : undefined}
              />
              <div className='flex flex-wrap gap-3'>
                {state === 'sent' && (
                  <TextButton onClick={() => setState('responseFailed')}>
                    응답 실패 보기
                  </TextButton>
                )}
                {hasStoredSize && (
                  <TextButton onClick={() => setHasStoredSize(false)}>
                    서버 내역 복원
                  </TextButton>
                )}
                <TextButton
                  onClick={() => {
                    setState('draft');
                    setHasStoredSize(true);
                  }}
                >
                  처음으로
                </TextButton>
              </div>
              {state === 'responseFailed' && (
                <p
                  role='status'
                  className={`${text.caption.caption1.regular} ${color.text.error}`}
                >
                  에이전트 응답을 받지 못했어요.
                </p>
              )}
            </div>
          )}
          {!hasSentAttachment && (
            <p
              className={`${text.caption.caption1.regular} ${color.text.secondary} mt-4`}
            >
              첨부 파일을 전송하면 여기에 나타나요.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function FileItemExamples() {
  const [draftAttached, setDraftAttached] = useState(true);

  return (
    <div className='grid gap-[1.5rem]'>
      <div className={`${fileExamplePanel} ${fileExampleGrid} md:grid-cols-3`}>
        <div className={`${fileExampleCell} flex flex-col gap-3`}>
          <h3
            className={`${text.body.body2.semibold} ${fileExampleHeading} w-full`}
          >
            Row · 보낸 첨부
          </h3>
          <FileItem fileName='제목.pdf' fileSize='1.2 MB' />
        </div>
        <div className={`${fileExampleCell} flex flex-col gap-3`}>
          <h3
            className={`${text.body.body2.semibold} ${fileExampleHeading} w-full`}
          >
            Row · 크기 정보 없음
          </h3>
          <FileItem fileName='서버에서 복원한 첨부.pdf' />
        </div>
        <div className={`${fileExampleCell} flex flex-col items-start gap-3`}>
          <h3
            className={`${text.body.body2.semibold} ${fileExampleHeading} w-full`}
          >
            Row · 전송 전 첨부
          </h3>
          {draftAttached ? (
            <FileItem
              fileName={draftName}
              fileSize='1.2 MB'
              showRemove
              onRemove={() => setDraftAttached(false)}
            />
          ) : (
            <TextButton onClick={() => setDraftAttached(true)}>
              예시 첨부 복원
            </TextButton>
          )}
        </div>
      </div>
      <CorrectionPdfExample initiallySelected />
      <AgentFileItemExample />
    </div>
  );
}
