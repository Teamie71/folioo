import { ChatAttachmentIcon, ChatSendArrowIcon, CloseIcon } from '@bud-design/icons';
import { useRef, useState, type KeyboardEvent } from 'react';

import { IconButton } from '../../Button/IconButton/IconButton';
import { cx } from '../../../utils/cx';
import { TextField } from '../TextField/TextField';
import * as styles from './AgentTextField.css';

const maxLength = 500;

export type AgentTextFieldSubmission = {
  text: string;
  attachment: File | null;
};

export type AgentTextFieldProps = {
  className?: string;
  layout?: 'panel' | 'wide' | 'sheet';
  placeholder?: string;
  disabled?: boolean;
  isGenerating?: boolean;
  filePicker?: false | { accept?: string } | { onClick: () => void };
  onSend: (submission: AgentTextFieldSubmission) => boolean | void | Promise<boolean | void>;
  onStop?: () => void | Promise<void>;
};

export function AgentTextField({
  className,
  layout = 'panel',
  placeholder = layout === 'sheet' ? '질문하세요.' : '내용 또는 파일을 추가해 주세요.',
  disabled = false,
  isGenerating = false,
  filePicker = {},
  onSend,
  onStop,
}: AgentTextFieldProps) {
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const actionPending = useRef(false);

  const usesNativePicker = filePicker !== false && !('onClick' in filePicker);
  const canSend = !disabled && !busy && !isGenerating && Boolean(draft.trim() || attachment);

  function openFilePicker() {
    if (filePicker === false) return;
    if ('onClick' in filePicker) {
      filePicker.onClick();
    } else {
      fileInput.current?.click();
    }
  }

  async function runAction(action: 'send' | 'stop') {
    if (actionPending.current || disabled) return;
    if (action === 'send' && (!canSend || composing.current)) return;
    if (action === 'stop' && (!isGenerating || !onStop)) return;

    actionPending.current = true;
    setBusy(true);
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
      actionPending.current = false;
      setBusy(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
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
  }

  return (
    <div className={className}>
      <form
        className={cx(styles.composer, styles.layout[layout])}
        onSubmit={(event) => {
          event.preventDefault();
          void runAction('send');
        }}
      >
        {attachment && (
          <div className={styles.attachment}>
            <span className={styles.fileName} title={attachment.name}>
              {attachment.name}
            </span>
            <IconButton
              size="s"
              aria-label="첨부 파일 삭제"
              icon={<CloseIcon />}
              disabled={disabled || busy}
              onClick={() => {
                inputRef.current?.focus();
                setAttachment(null);
              }}
            />
          </div>
        )}
        <TextField.Input
          ref={inputRef}
          className={styles.input}
          aria-label="에이전트 채팅 입력"
          placeholder={placeholder}
          value={draft}
          maxLength={maxLength}
          disabled={disabled}
          readOnly={busy}
          onChange={(event) => {
            setDraft(event.currentTarget.value.slice(0, maxLength));
            setErrorMessage(undefined);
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
          onKeyDown={handleKeyDown}
        />
        {usesNativePicker && (
          <input
            ref={fileInput}
            type="file"
            aria-label="첨부 파일 선택"
            accept={filePicker.accept}
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) {
                setAttachment(file);
                setErrorMessage(undefined);
              }
              event.currentTarget.value = '';
            }}
          />
        )}
        <div className={styles.actions}>
          <IconButton
            size="hug"
            className={styles.attach}
            aria-label="파일 첨부"
            icon={<ChatAttachmentIcon />}
            disabled={disabled || busy || filePicker === false}
            onClick={openFilePicker}
          />
          {isGenerating ? (
            <IconButton
              preset="send"
              aria-label="응답 생성 중지"
              icon={<span className={styles.stop} />}
              disabled={disabled || busy || !onStop}
              onClick={(event) => {
                event.preventDefault();
                void runAction('stop');
              }}
            />
          ) : (
            <IconButton
              preset="send"
              type="submit"
              aria-label="보내기"
              icon={<ChatSendArrowIcon />}
              disabled={!canSend}
            />
          )}
        </div>
      </form>
      {errorMessage && (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
