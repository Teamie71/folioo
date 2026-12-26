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
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
export const agentLengthError = `입력 가능한 최대 글자수(${agentMaxLength}자)를 초과했어요.`;

function AgentMessageInput({
  className,
  onChange,
  onLengthExceeded,
  ...props
}: TextFieldInputProps & { onLengthExceeded: () => void }) {
  const composing = useRef(false);

  return (
    <TextField.Input
      {...props}
      className={`${agentStyles.input} ${className ?? ''}`}
      onChange={(event) => {
        if (event.currentTarget.value.length > agentMaxLength) {
          onLengthExceeded();
          return;
        }
        onChange?.(event);
      }}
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
  onLengthExceeded,
  children,
}: {
  layout?: AgentChatComposerProps['layout'];
  input: TextFieldInputProps & { value: string; maxLength?: never };
  attachment?: ReactNode;
  onLengthExceeded: () => void;
  children: ReactNode;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const inputPosition = useRef<HTMLDivElement>(null);
  const attachmentRow = useRef<HTMLDivElement>(null);
  const inputMotion = useRef<Animation | null>(null);
  const inputScrollTop = useRef(0);
  const previousPosition = useRef<{ attached: boolean; x: number; y: number }>(
    null,
  );
  const attached = Boolean(attachment);

  useLayoutEffect(() => {
    const outer = shell.current;
    const inner = content.current;
    if (!outer || !inner) return;

    const updateHeight = () => {
      outer.style.height = inner.getBoundingClientRect().height + 'px';
    };
    updateHeight();

    const observer = new ResizeObserver(updateHeight);
    observer.observe(inner, { box: 'border-box' });
    return () => observer.disconnect();
  }, [attached]);

  const measure = useRef<HTMLDivElement>(null);
  const [wraps, setWraps] = useState(false);

  useLayoutEffect(() => {
    const element = measure.current;
    if (!element) return;

    const updateWraps = () => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
      setWraps(element.offsetHeight > lineHeight + 1);
    };
    updateWraps();
    const observer = new ResizeObserver(updateWraps);
    observer.observe(element);
    return () => observer.disconnect();
  }, [input.value]);

  const expanded = attached || input.value.includes('\n') || wraps;

  useLayoutEffect(() => {
    const inner = content.current;
    const position = inputPosition.current;
    const field = position?.firstElementChild;
    if (!inner || !position || !field) return;

    const previousScrollTop = inputScrollTop.current;
    const origin = inner.getBoundingClientRect();
    const target = position.getBoundingClientRect();
    const scrollTop = position.parentElement?.scrollTop ?? 0;
    inputScrollTop.current = scrollTop;
    const next = {
      attached,
      x: target.left - origin.left,
      y: target.top - origin.top + scrollTop,
    };
    const previous = previousPosition.current;
    previousPosition.current = next;
    if (!previous || previous.attached === attached) return;

    inputMotion.current?.cancel();
    // 첨부를 지울 때는 본문을 즉시 위로 옮겨 줄어드는 입력창에 가려지지 않게 한다.
    if (
      !attached ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;

    const x = previous.x - next.x;
    // 브라우저가 첨부 높이만큼 스크롤을 보정한 경우에는 그 이동을 다시 적용하지 않는다.
    const y = previous.y - next.y + (scrollTop - previousScrollTop);
    inputMotion.current = field.animate(
      [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
      agentStyles.composerMotion,
    );

    attachmentRow.current?.animate(
      [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }],
      agentStyles.composerMotion,
    );
  }, [attached, expanded, layout]);

  return (
    <div ref={shell} className={agentStyles.composer}>
      <div
        ref={content}
        className={`${agentStyles.content} ${agentStyles.layout[layout]}`}
        data-expanded={expanded ? '' : undefined}
      >
        <div ref={measure} aria-hidden='true' className={agentStyles.measure}>
          {input.value || '\u00a0'}
          {input.value.endsWith('\n') ? '\u200b' : ''}
        </div>
        <div
          className={agentStyles.inputScroll}
          onScroll={(event) => {
            inputScrollTop.current = event.currentTarget.scrollTop;
          }}
        >
          {attachment && (
            <div ref={attachmentRow} className={agentStyles.attachment}>
              {attachment}
            </div>
          )}
          <div ref={inputPosition}>
            <AgentMessageInput {...input} onLengthExceeded={onLengthExceeded} />
          </div>
        </div>
      </div>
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
  const [notice, setNotice] = useState<{
    message: string;
    sequence: number;
  }>();
  const composerRef = useRef<HTMLFormElement>(null);
  const sendPending = useRef(false);
  const stopPending = useRef(false);

  const busy = isSending || isStopping;
  const canSend =
    !disabled && !busy && !isGenerating && Boolean(draft.trim() || attachment);

  function showNotice(message: string) {
    setNotice((current) => ({
      message,
      sequence: (current?.sequence ?? 0) + 1,
    }));
  }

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
          onLengthExceeded={() => showNotice(agentLengthError)}
          input={{
            'aria-label': '에이전트 채팅 입력',
            placeholder,
            value: draft,
            disabled,
            readOnly: busy,
            onChange: (event) => {
              setDraft(event.currentTarget.value);
              setNotice((current) =>
                current?.message === agentLengthError ? undefined : current,
              );
              setErrorMessage(undefined);
            },
          }}
          attachment={
            attachment && (
              <AgentAttachment
                file={attachment}
                onRemove={busy ? undefined : () => setAttachment(null)}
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
                setNotice(undefined);
                setErrorMessage(undefined);
              }
            }}
            onValidationError={(error) => showNotice(agentFileErrors[error])}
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
      {notice && (
        <Toast
          key={notice.sequence}
          placement='anchor'
          anchor={composerRef}
          message={notice.message}
          showIcon
          duration={3500}
          onOpenChange={(open) => {
            if (!open) setNotice(undefined);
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
