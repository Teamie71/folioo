'use client';

import { ChatAttachmentIcon, ChatSendArrowIcon } from '@bud-design/icons';
import {
  FileItem,
  FilePicker,
  IconButton,
  TextField,
  Toast,
  type TextFieldInputProps,
} from '@bud-design/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { agentFileErrors, agentFilePolicy } from './agentChatAttachmentPolicy';
import * as agentStyles from './AgentChatComposer.css';

export type AgentSubmission = {
  text: string;
  attachment: File | null;
};

export type AgentChatComposerProps = {
  className?: string;
  layout?: 'panel' | 'wide' | 'sheet';
  placeholder?: string;
  disabled?: boolean;
  isGenerating?: boolean;
  onSend: (
    submission: AgentSubmission,
  ) => boolean | void | Promise<boolean | void>;
  onStop?: () => void | Promise<void>;
};

const agentMaxLength = 500;

function AgentMessageInput({
  className,
  maxLength = agentMaxLength,
  ...props
}: TextFieldInputProps) {
  const composing = useRef(false);

  return (
    <TextField.Input
      {...props}
      maxLength={maxLength}
      className={`${agentStyles.input} ${className ?? ''}`}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
      }}
      onBlur={() => {
        composing.current = false;
      }}
      onKeyDown={(event) => {
        if (
          event.key !== 'Enter' ||
          event.shiftKey ||
          event.defaultPrevented ||
          composing.current ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229
        ) {
          return;
        }

        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
      }}
    />
  );
}

export function AgentComposerFields({
  layout = 'panel',
  input,
  attachment,
  children,
}: {
  layout?: AgentChatComposerProps['layout'];
  input: TextFieldInputProps & { value: string };
  attachment?: ReactNode;
  children: ReactNode;
}) {
  const measure = useRef<HTMLDivElement>(null);
  const [wraps, setWraps] = useState(false);

  useEffect(() => {
    const element = measure.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
      setWraps(entry.contentRect.height > lineHeight + 1);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const expanded = Boolean(attachment) || input.value.includes('\n') || wraps;

  return (
    <div
      className={`${agentStyles.composer} ${agentStyles.layout[layout]}`}
      data-expanded={expanded ? '' : undefined}
    >
      <div ref={measure} aria-hidden='true' className={agentStyles.measure}>
        {input.value || '\u00a0'}
        {input.value.endsWith('\n') ? '\u200b' : ''}
      </div>
      {attachment && <div className={agentStyles.attachment}>{attachment}</div>}
      <AgentMessageInput {...input} />
      <div className={agentStyles.actions}>{children}</div>
    </div>
  );
}

export type AttachmentInfo = { name: string; size?: number };

function formatFileSize(bytes: number) {
  const kibibyte = 1024;
  if (bytes < kibibyte) return bytes + ' B';
  if (bytes < kibibyte ** 2) return (bytes / kibibyte).toFixed(1) + ' KB';
  return (bytes / kibibyte ** 2).toFixed(1) + ' MB';
}

export function AgentAttachment({
  file,
  onRemove,
  className,
}: {
  file: AttachmentInfo;
  onRemove?: () => void;
  className?: string;
}) {
  const fileProps = {
    appearance: 'Row' as const,
    className,
    fileName: file.name,
    fileSize: file.size === undefined ? undefined : formatFileSize(file.size),
    icon: file.name.toLowerCase().endsWith('.pdf') ? undefined : (
      <ChatAttachmentIcon
        width={24}
        height={24}
        aria-hidden='true'
        focusable={false}
      />
    ),
  };

  return onRemove ? (
    <FileItem {...fileProps} showRemove onRemove={onRemove} />
  ) : (
    <FileItem {...fileProps} />
  );
}

export function AgentChatComposer({
  className,
  layout = 'panel',
  placeholder = layout === 'sheet'
    ? '질문하세요.'
    : '내용 또는 파일을 추가해 주세요.',
  disabled = false,
  isGenerating = false,
  onSend,
  onStop,
}: AgentChatComposerProps) {
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [fileNotice, setFileNotice] = useState<{
    message: string;
    sequence: number;
  }>();
  const composerRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sendPending = useRef(false);
  const stopPending = useRef(false);

  const busy = isSending || isStopping;
  const canSend =
    !disabled && !busy && !isGenerating && Boolean(draft.trim() || attachment);

  async function runAction(action: 'send' | 'stop') {
    const pending = action === 'send' ? sendPending : stopPending;
    const setPending = action === 'send' ? setIsSending : setIsStopping;

    if (disabled || pending.current) return;
    if (action === 'send' && (!canSend || stopPending.current)) return;
    if (action === 'stop' && (!isGenerating || !onStop)) return;

    pending.current = true;
    setPending(true);
    setErrorMessage(undefined);

    try {
      if (action === 'stop') {
        await onStop?.();
      } else {
        const accepted = await onSend({ text: draft.trim(), attachment });
        if (accepted === false) {
          setErrorMessage('메시지를 보내지 못했어요. 다시 시도해 주세요.');
        } else {
          setDraft('');
          setAttachment(null);
        }
      }
    } catch {
      setErrorMessage(
        action === 'send'
          ? '메시지를 보내지 못했어요. 다시 시도해 주세요.'
          : '응답 생성을 중지하지 못했어요. 다시 시도해 주세요.',
      );
    } finally {
      pending.current = false;
      setPending(false);
    }
  }

  return (
    <div className={className}>
      <form
        ref={composerRef}
        onSubmit={(event) => {
          event.preventDefault();
          void runAction('send');
        }}
      >
        <AgentComposerFields
          layout={layout}
          input={{
            ref: inputRef,
            'aria-label': '에이전트 채팅 입력',
            placeholder,
            value: draft,
            disabled,
            readOnly: busy,
            onChange: (event) => {
              setDraft(event.currentTarget.value.slice(0, agentMaxLength));
              setErrorMessage(undefined);
            },
          }}
          attachment={
            attachment && (
              <AgentAttachment
                file={attachment}
                onRemove={
                  busy
                    ? undefined
                    : () => {
                        inputRef.current?.focus();
                        setAttachment(null);
                      }
                }
              />
            )
          }
        >
          <FilePicker
            appearance='Icon'
            policy={agentFilePolicy}
            disabled={disabled || busy}
            onFilesSelect={([file]) => {
              if (file) {
                setAttachment(file);
                setFileNotice(undefined);
                setErrorMessage(undefined);
              }
            }}
            onValidationError={(error) =>
              setFileNotice((current) => ({
                message: agentFileErrors[error],
                sequence: (current?.sequence ?? 0) + 1,
              }))
            }
          />
          {isGenerating ? (
            <IconButton
              preset='send'
              aria-label='응답 생성 중지'
              icon={<span className={agentStyles.stop} />}
              disabled={disabled || isStopping || !onStop}
              onClick={(event) => {
                event.preventDefault();
                void runAction('stop');
              }}
            />
          ) : (
            <IconButton
              preset='send'
              type='submit'
              aria-label='보내기'
              icon={<ChatSendArrowIcon />}
              disabled={!canSend}
            />
          )}
        </AgentComposerFields>
      </form>
      {fileNotice && (
        <Toast
          key={fileNotice.sequence}
          placement='anchor'
          anchor={composerRef}
          message={fileNotice.message}
          showIcon
          duration={3500}
          onOpenChange={(open) => {
            if (!open) setFileNotice(undefined);
          }}
        />
      )}
      {errorMessage && (
        <p className={agentStyles.error} role='alert'>
          {errorMessage}
        </p>
      )}
    </div>
  );
}
