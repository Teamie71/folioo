'use client';

import { useRef, useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { Toast } from '@/components/bud/Alert/Toast';
import { IconButton } from '@/components/bud/Button/IconButton';
import { TextButton } from '@/components/bud/Button/TextButton';
import { FileItem } from '@/components/bud/Files/FileItem';
import {
  FilePicker,
  type FilePickerHandle,
} from '@/components/bud/Files/FilePicker';
import { ChatSendArrowIcon } from '@/components/bud/Icons';
import { CorrectionPdfExample } from './FileItemExamples';
import {
  fileExampleCell,
  fileExampleGrid,
  fileExampleHeading,
  fileExamplePanel,
} from './fileExampleLayout';
import {
  agentFileErrors,
  agentFilePolicy,
  correctionFilePolicy,
} from './fileExamplePolicies';

const examplePrompt = '이 자기소개서에서 사용한 소재를 경험으로 정리해줘.';

function PickerVariants() {
  const [fileName, setFileName] = useState('');
  const props = {
    policy: agentFilePolicy,
    onFilesSelect: ([file]: File[]) => setFileName(file.name),
  };

  return (
    <div className={fileExamplePanel}>
      <h3 className={`${fileExampleCell} ${text.body.body2.semibold}`}>
        외형과 상태
      </h3>
      <div
        className={`${fileExampleGrid} grid-cols-2 border-t ${color.border.divider} lg:grid-cols-[minmax(0,32.75rem)_minmax(0,1fr)_minmax(0,1fr)]`}
      >
        <div
          className={`${fileExampleCell} col-span-2 grid gap-2 lg:col-span-1`}
        >
          <h4 className={text.caption.caption1.semibold}>Area</h4>
          <div className='w-full max-w-[29.75rem]'>
            <FilePicker
              policy={correctionFilePolicy}
              onFilesSelect={props.onFilesSelect}
            />
          </div>
        </div>
        <div
          className={`${fileExampleCell} grid content-start justify-items-start gap-2`}
        >
          <h4 className={text.caption.caption1.semibold}>Icon · Default</h4>
          <FilePicker appearance='Icon' {...props} />
        </div>
        <div
          className={`${fileExampleCell} grid content-start justify-items-start gap-2`}
        >
          <h4 className={text.caption.caption1.semibold}>Icon · Hover</h4>
          <FilePicker appearance='Icon' state='Hover' {...props} />
        </div>
      </div>
      {fileName && (
        <output
          className={`${text.caption.caption1.regular} ${color.text.secondary} block border-t wrap-anywhere ${color.border.divider} ${fileExampleCell}`}
        >
          {fileName}
        </output>
      )}
    </div>
  );
}

function formatFileSize(bytes: number) {
  const kibibyte = 1024;
  if (bytes < kibibyte) return bytes + ' B';
  if (bytes < kibibyte ** 2) return (bytes / kibibyte).toFixed(1) + ' KB';
  return (bytes / kibibyte ** 2).toFixed(1) + ' MB';
}

function AgentPickerExample({ mobile = false }: { mobile?: boolean }) {
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<File>();
  const [sent, setSent] = useState('');
  const [working, setWorking] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [notice, setNotice] = useState({
    message: '',
    open: false,
    sequence: 0,
  });
  const composer = useRef<HTMLFormElement>(null);
  const picker = useRef<FilePickerHandle>(null);
  const canSend =
    Boolean(input.trim() || attachment) && !working && !limitReached;
  const isPdf = attachment?.name.toLowerCase().endsWith('.pdf');

  function showNotice(message: string) {
    setNotice((current) => ({
      message,
      open: true,
      sequence: current.sequence + 1,
    }));
  }

  return (
    <div className={fileExampleCell}>
      <h3 className={`${text.body.body2.semibold} ${fileExampleHeading}`}>
        {mobile ? '모바일 에이전트 입력창' : 'PC 에이전트 입력창'}
      </h3>
      <form
        ref={composer}
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSend) return;
          setSent(attachment?.name || input.trim());
          setInput('');
          setAttachment(undefined);
        }}
        className={`relative mt-[1rem] grid w-full ${mobile ? 'max-w-[20.5625rem]' : 'max-w-[22.5rem]'} ${radius['2xl']} ${color.bg.default}`}
        style={{
          boxShadow:
            '0 1px 4px ' +
            vars.shadowColor.default +
            ', inset 0 2px 4px ' +
            vars.shadowColor.chatInner,
        }}
      >
        {attachment && (
          <div className='min-w-0 pt-[0.5rem] pr-[0.75rem] pl-[1rem]'>
            {isPdf ? (
              <FileItem
                fileName={attachment.name}
                fileSize={formatFileSize(attachment.size)}
                showRemove
                onRemove={() => setAttachment(undefined)}
              />
            ) : (
              <div className='flex min-w-0 flex-wrap items-center justify-between gap-[0.5rem]'>
                <span
                  className={`${text.caption.caption1.regular} max-w-full wrap-anywhere`}
                >
                  {attachment.name}
                </span>
                <TextButton onClick={() => setAttachment(undefined)}>
                  첨부 파일 제거
                </TextButton>
              </div>
            )}
          </div>
        )}
        <div
          className='flex min-h-[3rem] min-w-0 items-center'
          style={{
            paddingInline: mobile
              ? vars.spacing.xl + ' ' + vars.spacing.sm
              : vars.spacing.md + ' ' + vars.spacing.sm,
          }}
        >
          <input
            className={`${text.body.body2.regular} ${color.text.default} min-w-0 flex-1 bg-transparent placeholder:text-[color:var(--bud-color-text-placeholder)]`}
            aria-label={mobile ? '모바일 채팅 입력' : 'PC 채팅 입력'}
            placeholder={
              mobile ? '질문하세요.' : '내용 또는 파일을 추가해 주세요.'
            }
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <div
            className='flex shrink-0 items-center'
            style={{ gap: vars.spacing.xs }}
          >
            <FilePicker
              ref={picker}
              appearance='Icon'
              policy={agentFilePolicy}
              onFilesSelect={([file]) => {
                setAttachment(file);
                setNotice((current) => ({ ...current, open: false }));
              }}
              onValidationError={(error) => showNotice(agentFileErrors[error])}
            />
            <IconButton
              preset='send'
              type='submit'
              icon={<ChatSendArrowIcon color='inverse' />}
              aria-label='전송'
              disabled={!canSend}
            />
          </div>
        </div>
      </form>
      {!mobile && (
        <div className='mt-[0.5rem] grid gap-[0.5rem]'>
          <div className='flex flex-wrap gap-[1rem]'>
            <TextButton
              onClick={() => {
                setInput(examplePrompt);
                picker.current?.open();
              }}
            >
              예시 문구로 파일 첨부
            </TextButton>
            <TextButton
              onClick={() => showNotice(agentFileErrors.invalid_type)}
            >
              형식 Toast 보기
            </TextButton>
            <TextButton onClick={() => showNotice(agentFileErrors.too_large)}>
              용량 Toast 보기
            </TextButton>
          </div>
          <div
            className={`${text.caption.caption1.regular} flex flex-wrap gap-[1rem]`}
          >
            <label className='flex items-center gap-[0.5rem]'>
              <input
                type='checkbox'
                checked={working}
                onChange={(event) => setWorking(event.target.checked)}
              />
              작업 중
            </label>
            <label className='flex items-center gap-[0.5rem]'>
              <input
                type='checkbox'
                checked={limitReached}
                onChange={(event) => setLimitReached(event.target.checked)}
              />
              한도 도달
            </label>
          </div>
        </div>
      )}
      {sent && (
        <output
          className={`${text.caption.caption1.regular} ${color.text.secondary} mt-[0.5rem] block wrap-anywhere`}
        >
          보낸 내용 · {sent}
        </output>
      )}
      <Toast
        key={notice.sequence}
        placement='anchor'
        anchor={composer}
        open={notice.open}
        onOpenChange={(open) => setNotice((current) => ({ ...current, open }))}
        message={notice.message}
        showIcon
        duration={3500}
      />
    </div>
  );
}

export function FilePickerExamples() {
  return (
    <div className='grid gap-[2rem]'>
      <PickerVariants />
      <CorrectionPdfExample />
      <div className={`${fileExamplePanel} ${fileExampleGrid} md:grid-cols-2`}>
        <AgentPickerExample />
        <AgentPickerExample mobile />
      </div>
    </div>
  );
}
