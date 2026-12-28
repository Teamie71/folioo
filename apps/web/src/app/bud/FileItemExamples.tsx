'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { InlineNotice } from '@/components/bud/Alert/InlineNotice';
import { Stepper } from '@/components/bud/Alert/Stepper';
import { Toast } from '@/components/bud/Alert/Toast';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { TextButton } from '@/components/bud/Button/TextButton';
import { FileItem } from '@/components/bud/Files/FileItem';
import {
  FilePicker,
  type FilePickerError,
  type FilePickerHandle,
} from '@/components/bud/Files/FilePicker';
import { ChatSendArrowIcon } from '@/components/bud/Icons';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import {
  AgentAttachment,
  AgentComposerFields,
  agentLengthError,
  type AttachmentInfo,
} from './AgentChatComposer';
import {
  PdfExtractionExample,
  type PdfExtractionStage,
} from './PdfExtractionExample';
import {
  fileExampleCell,
  fileExampleGrid,
  fileExampleHeading,
  fileExamplePanel,
} from './fileExampleLayout';
import {
  agentFileErrors,
  agentFilePolicy,
  correctionFileErrors,
  correctionFilePolicy,
  validateCorrectionPdfSelection,
} from './fileExamplePolicies';

const draftName = '팀 프로젝트 사용자 조사 및 결과 발표 자료.pdf';
const portfolioName = '프로젝트 경험과 결과를 정리한 2026년 포트폴리오.pdf';

const correctionSteps = [
  '지원 정보',
  '포트폴리오 업로드',
  '기업 분석',
  '첨삭 결과',
];

export function CorrectionPdfExample({
  initiallySelected = false,
}: {
  initiallySelected?: boolean;
}) {
  const [fileName, setFileName] = useState<string | null>(
    initiallySelected ? portfolioName : null,
  );
  const [dialog, setDialog] = useState<'remove' | 'extract' | null>(null);
  const [error, setError] = useState<FilePickerError>();
  const [stage, setStage] = useState<PdfExtractionStage>('idle');
  const picker = useRef<FilePickerHandle>(null);
  const pickerSurface = useRef<HTMLDivElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const stageHeading = useRef<HTMLDivElement>(null);
  const selection = useRef(0);
  const restorePickerFocus = useRef(false);
  const focusSelectedFile = useRef(false);
  const focusExtraction = useRef(false);
  const errorId = useId();

  useEffect(() => {
    if (dialog) return;
    if (stage !== 'idle' && focusExtraction.current) {
      focusExtraction.current = false;
      stageHeading.current?.focus({ preventScroll: true });
    }
    if (fileName === null && stage === 'idle' && restorePickerFocus.current) {
      restorePickerFocus.current = false;
      picker.current?.focus();
    }
  }, [fileName, dialog, stage]);

  useLayoutEffect(() => {
    if (fileName && focusSelectedFile.current) {
      focusSelectedFile.current = false;
      removeButton.current?.focus({ preventScroll: true });
    }
  }, [fileName]);

  function reject(reason: FilePickerError) {
    selection.current += 1;
    setError(reason);
  }

  async function select(files: File[]) {
    const attempt = ++selection.current;
    const file = files[0];
    if (!file) return;

    const reason = await validateCorrectionPdfSelection(files);
    if (attempt !== selection.current) return;

    setError(reason ?? undefined);
    if (!reason) {
      const surface = pickerSurface.current;
      focusSelectedFile.current =
        surface?.contains(surface.ownerDocument.activeElement) ?? false;
      setFileName(file.name);
    }
  }

  function showExample(
    nextStage: PdfExtractionStage,
    name: string | null,
    reason?: FilePickerError,
  ) {
    selection.current += 1;
    setStage(nextStage);
    setFileName(name);
    setError(reason);
  }

  const fileSurface =
    fileName === null ? (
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
        removeButtonRef={removeButton}
        showRemove
        onRemove={() => setDialog('remove')}
      />
    );

  return (
    <div
      className={`${fileExamplePanel} ${fileExampleCell} grid gap-4`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = stage === 'idle' ? 'copy' : 'none';
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        if (stage !== 'idle') return;
        const files = Array.from(event.dataTransfer.files);
        if (!files.length) return;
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
        {initiallySelected && error && (
          <InlineNotice
            id={errorId}
            appearance='text'
            size='m'
            className='mt-2'
            message={correctionFileErrors[error]}
          />
        )}
      </div>
      {initiallySelected ? (
        <div ref={pickerSurface} className='w-full max-w-[29.75rem]'>
          {fileSurface}
        </div>
      ) : (
        <>
          <div className='w-full max-w-[66rem]'>
            <Stepper
              steps={correctionSteps}
              currentStep={2}
              accessibleName='포트폴리오 첨삭 진행 단계'
            />
          </div>
          {stage === 'idle' ? (
            <section className='grid gap-4'>
              <div>
                <h4 className={`${text.header.h5} ${color.text.default}`}>
                  PDF 포트폴리오 업로드{' '}
                  <span className={color.text.error}>*</span>
                </h4>
                {error && (
                  <InlineNotice
                    id={errorId}
                    appearance='text'
                    size='m'
                    className='mt-2'
                    message={correctionFileErrors[error]}
                  />
                )}
              </div>
              <div
                className={`grid w-full max-w-[66rem] items-center gap-5 border p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,29.75rem)] ${radius.xl} ${color.border.divider} ${color.bg.default}`}
                style={{ boxShadow: vars.shadow.chatCard }}
              >
                <div className='flex flex-col items-start gap-5 lg:pl-8'>
                  <div
                    className={`${text.caption.caption1.regular} ${color.text.default}`}
                  >
                    <p>
                      업로드하신 포트폴리오 파일의 텍스트를 추출하여 첨삭을
                      진행해요.
                    </p>
                    <p>
                      최대 {correctionFilePolicy.maxSizeBytes / 1024 ** 2}MB의
                      파일, 최대 4개의 활동 첨삭이 가능해요.
                    </p>
                  </div>
                  <ActionButton
                    size='l'
                    disabled={!fileName}
                    onClick={() => setDialog('extract')}
                  >
                    텍스트 추출하기
                  </ActionButton>
                </div>
                <div
                  ref={pickerSurface}
                  className='w-full max-w-[29.75rem] min-w-0'
                >
                  {fileSurface}
                </div>
              </div>
            </section>
          ) : (
            <div ref={stageHeading} tabIndex={-1}>
              <PdfExtractionExample
                stage={stage}
                onRetry={() => {
                  focusExtraction.current = true;
                  setStage('pending');
                }}
              />
            </div>
          )}
          <div
            className={`flex flex-wrap gap-3 border-t pt-3 ${color.border.divider}`}
          >
            <TextButton onClick={() => showExample('idle', null)}>
              선택 전 보기
            </TextButton>
            <TextButton onClick={() => showExample('idle', portfolioName)}>
              선택 후 보기
            </TextButton>
            <TextButton
              onClick={() => showExample('idle', fileName, 'invalid_type')}
            >
              형식 오류 보기
            </TextButton>
            <TextButton
              onClick={() => showExample('idle', fileName, 'too_large')}
            >
              용량 오류 보기
            </TextButton>
            <TextButton
              onClick={() => showExample('idle', fileName, 'too_many')}
            >
              개수 오류 보기
            </TextButton>
            <TextButton onClick={() => showExample('pending', portfolioName)}>
              추출 대기 보기
            </TextButton>
            <TextButton onClick={() => showExample('failed', portfolioName)}>
              추출 실패 보기
            </TextButton>
            <TextButton onClick={() => showExample('restored', portfolioName)}>
              추출 결과 복원
            </TextButton>
          </div>
        </>
      )}
      <ConfirmModal
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={
          dialog === 'extract'
            ? '이 파일의 텍스트를 추출하시겠습니까?'
            : '이 파일을 정말 삭제하시겠습니까?'
        }
        showDescription={dialog === 'extract'}
        description={
          dialog === 'extract'
            ? '추출 시작 후 파일을 변경할 수 없어요.'
            : undefined
        }
        confirmLabel={dialog === 'extract' ? '추출' : '삭제'}
        confirmButtonColor={dialog === 'extract' ? 'primary' : 'default'}
        onConfirm={() => {
          selection.current += 1;
          setError(undefined);
          if (dialog === 'extract') {
            focusExtraction.current = true;
            setStage('pending');
          } else {
            restorePickerFocus.current = true;
            setFileName(null);
          }
        }}
      />
    </div>
  );
}

type AgentFileState =
  'draft' | 'removed' | 'ticketFailed' | 'sent' | 'responseFailed';

const initialAgentMessage =
  '이 자기소개서에서 사용한 소재를 경험으로 정리해줘. 200건을 살펴보니 비슷한 질문이 많아서 안내 문구를 바꿨고, 반복 문의가 30% 줄었어';

function AgentFileItemExample() {
  const [state, setState] = useState<AgentFileState>('draft');
  const initialFile = { name: draftName, size: Math.round(1.2 * 1024 ** 2) };
  const [file, setFile] = useState<AttachmentInfo>(initialFile);
  const [hasStoredSize, setHasStoredSize] = useState(true);
  const [notice, setNotice] = useState<{
    message: string;
    sequence: number;
  }>();
  const [message, setMessage] = useState(initialAgentMessage);
  const [sentMessage, setSentMessage] = useState('');
  const composer = useRef<HTMLFormElement>(null);
  const hasDraft = state === 'draft' || state === 'ticketFailed';
  const hasSentAttachment = state === 'sent' || state === 'responseFailed';

  function showNotice(message: string) {
    setNotice((previous) => ({
      message,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
  }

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
          <form
            ref={composer}
            onSubmit={(event) => {
              event.preventDefault();
              if (!hasDraft) return;
              setSentMessage(message.trim());
              setMessage('');
              setState('sent');
            }}
            className='mt-4 w-full max-w-[22.5rem]'
          >
            <AgentComposerFields
              onLengthExceeded={() => showNotice(agentLengthError)}
              input={{
                'aria-label': '첨부 메시지 입력',
                placeholder: '내용 또는 파일을 추가해 주세요.',
                value: message,
                onChange: (event) => {
                  setMessage(event.currentTarget.value);
                  setNotice((current) =>
                    current?.message === agentLengthError ? undefined : current,
                  );
                },
              }}
              attachment={
                hasDraft && (
                  <AgentAttachment
                    file={file}
                    onRemove={() => setState('removed')}
                  />
                )
              }
            >
              <FilePicker
                appearance='Icon'
                policy={agentFilePolicy}
                onFilesSelect={([nextFile]) => {
                  setFile(nextFile);
                  setHasStoredSize(true);
                  setState('draft');
                  setNotice(undefined);
                }}
                onValidationError={(reason) =>
                  showNotice(agentFileErrors[reason])
                }
              />
              <IconButton
                preset='send'
                icon={<ChatSendArrowIcon color='inverse' />}
                aria-label='예시 첨부 전송'
                disabled={!hasDraft}
                type='submit'
              />
            </AgentComposerFields>
          </form>
          {notice && (
            <Toast
              key={notice.sequence}
              placement='anchor'
              anchor={composer}
              message={notice.message}
              showIcon
              duration={2000}
              onOpenChange={(open) => {
                if (!open) setNotice(undefined);
              }}
            />
          )}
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
              <AgentAttachment
                file={hasStoredSize ? file : { name: file.name }}
              />
              {sentMessage && (
                <p
                  className={`${text.caption.caption1.regular} ${color.text.default} wrap-anywhere whitespace-pre-wrap`}
                >
                  {sentMessage}
                </p>
              )}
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
                    setFile(initialFile);
                    setHasStoredSize(true);
                    setMessage(initialAgentMessage);
                    setSentMessage('');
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
  const [uploadingAttached, setUploadingAttached] = useState(true);
  const [retryState, setRetryState] = useState<'error' | 'uploading' | 'sent'>(
    'error',
  );
  const draftRemoveButton = useRef<HTMLButtonElement>(null);
  const draftRestoreButton = useRef<HTMLButtonElement>(null);
  const shouldFocusDraftControl = useRef(false);
  const retryTimer = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!shouldFocusDraftControl.current) return;
    shouldFocusDraftControl.current = false;
    const button = draftAttached ? draftRemoveButton : draftRestoreButton;
    button.current?.focus({ preventScroll: true });
  }, [draftAttached]);

  useEffect(() => {
    return () => {
      if (retryTimer.current !== null) {
        window.clearTimeout(retryTimer.current);
      }
    };
  }, []);

  function changeDraftAttachment(attached: boolean) {
    shouldFocusDraftControl.current = true;
    setDraftAttached(attached);
  }

  function handleRetryFailedFile() {
    setRetryState('uploading');
    if (retryTimer.current !== null) {
      window.clearTimeout(retryTimer.current);
    }
    retryTimer.current = window.setTimeout(() => {
      retryTimer.current = null;
      setRetryState('sent');
    }, 900);
  }

  return (
    <div className='grid gap-[1.5rem]'>
      <div className={`${fileExamplePanel} ${fileExampleGrid} md:grid-cols-3`}>
        <div className={`${fileExampleCell} flex flex-col gap-3`}>
          <h3
            className={`${text.body.body2.semibold} ${fileExampleHeading} w-full`}
          >
            Row · 보낸 첨부
          </h3>
          <div className='grid gap-2'>
            <h4 className={text.caption.caption1.regular}>짧은 파일 이름</h4>
            <FileItem fileName='제목.pdf' fileSize='1.2 MB' />
            <h4 className={text.caption.caption1.regular}>긴 파일 이름</h4>
            <FileItem fileName={draftName} fileSize='1.2 MB' />
          </div>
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
              removeButtonRef={draftRemoveButton}
              onRemove={() => changeDraftAttachment(false)}
            />
          ) : (
            <TextButton
              ref={draftRestoreButton}
              onClick={() => changeDraftAttachment(true)}
            >
              예시 첨부 복원
            </TextButton>
          )}
        </div>
      </div>
      <div className={`${fileExamplePanel} ${fileExampleGrid} md:grid-cols-2`}>
        <div className={`${fileExampleCell} flex flex-col items-start gap-3`}>
          <h3
            className={`${text.body.body2.semibold} ${fileExampleHeading} w-full`}
          >
            Row · 업로드 중
          </h3>
          {uploadingAttached ? (
            <FileItem
              fileName='제목.pdf'
              fileSize='1.2 MB'
              status='uploading'
              showRemove
              onRemove={() => setUploadingAttached(false)}
            />
          ) : (
            <TextButton onClick={() => setUploadingAttached(true)}>
              업로드 중 예시 복원
            </TextButton>
          )}
        </div>
        <div className={`${fileExampleCell} flex flex-col items-start gap-3`}>
          <h3
            className={`${text.body.body2.semibold} ${fileExampleHeading} w-full`}
          >
            Row · 전달 실패
          </h3>
          {retryState === 'error' && (
            <FileItem
              fileName='제목.pdf'
              status='error'
              statusText='전달 안 됨'
              action={
                <ActionButton
                  size='xs'
                  variant='neutralOutline'
                  onClick={handleRetryFailedFile}
                >
                  다시 시도
                </ActionButton>
              }
            />
          )}
          {retryState === 'uploading' && (
            <FileItem
              fileName='제목.pdf'
              fileSize='1.2 MB'
              status='uploading'
              showRemove
              onRemove={() => {
                if (retryTimer.current !== null) {
                  window.clearTimeout(retryTimer.current);
                  retryTimer.current = null;
                }
                setRetryState('error');
              }}
            />
          )}
          {retryState === 'sent' && (
            <>
              <FileItem fileName='제목.pdf' fileSize='1.2 MB' />
              <TextButton onClick={() => setRetryState('error')}>
                전달 실패 상태 보기
              </TextButton>
            </>
          )}
        </div>
      </div>
      <CorrectionPdfExample initiallySelected />
      <AgentFileItemExample />
    </div>
  );
}
