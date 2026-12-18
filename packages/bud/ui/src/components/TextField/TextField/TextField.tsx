import { ChatAttachmentIcon, ChatSendArrowIcon, CloseIcon } from '@bud-design/icons';
import {
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { IconButton } from '../../Button/IconButton/IconButton';
import { FilePicker } from '../../Files/FilePicker/FilePicker';
import * as styles from './TextField.css';
import * as agentStyles from './TextFieldAgent.css';

type AccessibleName =
  | { 'aria-label': string; 'aria-labelledby'?: string }
  | { 'aria-label'?: string; 'aria-labelledby': string };

export type TextFieldInputProps = Omit<
  ComponentProps<'textarea'>,
  keyof AccessibleName | 'children'
> &
  AccessibleName;

type BoxLabel =
  { showLabel?: true; label: string } | (AccessibleName & { showLabel: false; label?: never });

type BoxState =
  { state?: 'default'; errorMessage?: never } | { state: 'invalid'; errorMessage: string };

type SharedProps = {
  id?: string;
  className?: string;
  required?: boolean;
  style?: CSSProperties;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
};

type BoxControlProps = Omit<
  ComponentProps<'textarea'>,
  keyof SharedProps | 'children' | 'aria-invalid'
>;

type EditableBoxProps = BoxControlProps & BoxState & { showValue?: false };

type DisplayBoxProps = {
  showValue: true;
  value?: string;
  state?: 'default';
  errorMessage?: never;
};

type BoxProps = SharedProps &
  BoxLabel & {
    appearance?: 'box';
    showDescription?: boolean;
    description?: string;
    minHeight?: CSSProperties['minHeight'];
  } & (EditableBoxProps | DisplayBoxProps);

type LineProps = SharedProps &
  AccessibleName & {
    appearance: 'line';
    state?: 'default';
  } & Omit<ComponentProps<'input'>, keyof SharedProps | 'type' | 'children' | 'aria-invalid'>;

export type TextFieldAgentSubmission = {
  text: string;
  attachment: File | null;
};

export type TextFieldAgentProps = {
  appearance: 'agent';
  className?: string;
  layout?: 'panel' | 'wide' | 'sheet';
  placeholder?: string;
  disabled?: boolean;
  isGenerating?: boolean;
  filePicker?: false | { accept?: string } | { onClick: () => void };
  onSend: (submission: TextFieldAgentSubmission) => boolean | void | Promise<boolean | void>;
  onStop?: () => void | Promise<void>;
};

export type TextFieldProps = BoxProps | LineProps | TextFieldAgentProps;

function resizeTextarea(textarea: HTMLTextAreaElement) {
  const overflowY = textarea.style.overflowY;
  textarea.style.overflowY = 'hidden';
  textarea.style.blockSize = '0px';
  const borderSize = textarea.offsetHeight - textarea.clientHeight;
  textarea.style.blockSize = `${textarea.scrollHeight + borderSize}px`;
  textarea.style.overflowY = overflowY;
}

function AutoResizeTextarea({ ref, ...props }: ComponentProps<'textarea'>) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => textareaRef.current!, []);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (textarea && !CSS.supports('field-sizing', 'content')) {
      resizeTextarea(textarea);
    }
  });

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || CSS.supports('field-sizing', 'content')) return;

    const resize = () => resizeTextarea(textarea);
    let width = textarea.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === textarea.clientWidth) return;
      width = textarea.clientWidth;
      resize();
    });
    observer.observe(textarea);

    const form = textarea.form;
    let resetFrame = 0;
    const resizeAfterReset = () => {
      cancelAnimationFrame(resetFrame);
      resetFrame = requestAnimationFrame(resize);
    };
    form?.addEventListener('reset', resizeAfterReset);
    textarea.addEventListener('input', resize);
    document.fonts.addEventListener('loadingdone', resize);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(resetFrame);
      form?.removeEventListener('reset', resizeAfterReset);
      textarea.removeEventListener('input', resize);
      document.fonts.removeEventListener('loadingdone', resize);
    };
  }, [props.form]);

  return <textarea {...props} ref={textareaRef} />;
}

function TextFieldInput({ className, rows = 1, ...props }: TextFieldInputProps) {
  return (
    <AutoResizeTextarea
      {...props}
      rows={rows}
      className={[styles.embeddedInput, className].filter(Boolean).join(' ')}
    />
  );
}

function StandardTextField(props: BoxProps | LineProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const fieldClass = [styles.field, props.className].filter(Boolean).join(' ');

  if (props.appearance === 'line') {
    const { appearance, className, state, required = true, ...inputProps } = props;

    return (
      <div className={fieldClass}>
        <input {...inputProps} type="text" id={id} className={styles.line} required={required} />
      </div>
    );
  }

  const {
    appearance,
    className,
    showLabel = true,
    label,
    required = true,
    showDescription = true,
    description,
    state = 'default',
    errorMessage,
    showValue,
    minHeight,
    style,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    ...textareaProps
  } = props;
  const isInvalid = state === 'invalid';
  const labelId = `${id}-label`;
  const descriptionId =
    showLabel && showDescription && description ? `${id}-description` : undefined;
  const errorId = isInvalid && errorMessage ? `${id}-error` : undefined;
  const describedBy =
    [ariaDescribedBy, descriptionId, errorId].filter(Boolean).join(' ') || undefined;
  const controlStyle = minHeight === undefined ? style : { ...style, minBlockSize: minHeight };
  const labelContent = (
    <>
      {label}
      {required && (
        <span className={styles.required} aria-hidden="true">
          *
        </span>
      )}
    </>
  );

  return (
    <div
      className={fieldClass}
      data-invalid={errorId ? '' : undefined}
      role={showValue ? 'group' : undefined}
      aria-label={showValue ? ariaLabel : undefined}
      aria-labelledby={
        showValue ? (ariaLabelledBy ?? (showLabel ? labelId : undefined)) : undefined
      }
      aria-describedby={showValue ? describedBy : undefined}
    >
      {showLabel && (
        <div className={styles.header}>
          {showValue ? (
            <span id={labelId} className={styles.label}>
              {labelContent}
            </span>
          ) : (
            <label htmlFor={id} className={styles.label}>
              {labelContent}
            </label>
          )}
          {descriptionId && (
            <p id={descriptionId} className={styles.description}>
              {description}
            </p>
          )}
        </div>
      )}
      {errorId && (
        <p id={errorId} className={styles.error}>
          {errorMessage}
        </p>
      )}
      {showValue ? (
        <div id={id} className={styles.value} style={controlStyle}>
          {textareaProps.value ?? ''}
        </div>
      ) : (
        <AutoResizeTextarea
          {...textareaProps}
          className={styles.textarea}
          id={id}
          style={controlStyle}
          required={required}
          aria-invalid={isInvalid || undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={describedBy}
        />
      )}
    </div>
  );
}

const agentMaxLength = 500;

function TextFieldAgent({
  className,
  layout = 'panel',
  placeholder = layout === 'sheet' ? '질문하세요.' : '내용 또는 파일을 추가해 주세요.',
  disabled = false,
  isGenerating = false,
  filePicker = {},
  onSend,
  onStop,
}: TextFieldAgentProps) {
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const sendPending = useRef(false);
  const stopPending = useRef(false);

  const busy = isSending || isStopping;
  const usesNativePicker = filePicker !== false && !('onClick' in filePicker);
  const canSend = !disabled && !busy && !isGenerating && Boolean(draft.trim() || attachment);

  async function runAction(action: 'send' | 'stop') {
    const pending = action === 'send' ? sendPending : stopPending;
    const setPending = action === 'send' ? setIsSending : setIsStopping;

    if (disabled || pending.current) return;
    if (action === 'send' && (!canSend || stopPending.current || composing.current)) return;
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
        className={`${agentStyles.composer} ${agentStyles.layout[layout]}`}
        onSubmit={(event) => {
          event.preventDefault();
          void runAction('send');
        }}
      >
        {attachment && (
          <div className={agentStyles.attachment}>
            <span className={agentStyles.fileName} title={attachment.name}>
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
        <TextFieldInput
          ref={inputRef}
          className={agentStyles.input}
          aria-label="에이전트 채팅 입력"
          placeholder={placeholder}
          value={draft}
          maxLength={agentMaxLength}
          disabled={disabled}
          readOnly={busy}
          onChange={(event) => {
            setDraft(event.currentTarget.value.slice(0, agentMaxLength));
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
        <div className={agentStyles.actions}>
          {usesNativePicker ? (
            <FilePicker
              appearance="Icon"
              className={agentStyles.attach}
              policy={{
                accept: filePicker.accept ?? '',
                maxFiles: 1,
                maxSizeBytes: Number.POSITIVE_INFINITY,
              }}
              disabled={disabled || busy}
              onFilesSelect={([file]) => {
                if (file) {
                  setAttachment(file);
                  setErrorMessage(undefined);
                }
              }}
              onValidationError={() => setErrorMessage('첨부할 수 없는 파일이에요.')}
            />
          ) : (
            <IconButton
              size="hug"
              className={agentStyles.attach}
              aria-label="파일 첨부"
              icon={<ChatAttachmentIcon />}
              disabled={disabled || busy || filePicker === false}
              onClick={filePicker === false ? undefined : filePicker.onClick}
            />
          )}
          {isGenerating ? (
            <IconButton
              preset="send"
              aria-label="응답 생성 중지"
              icon={<span className={agentStyles.stop} />}
              disabled={disabled || isStopping || !onStop}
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
        <p className={agentStyles.error} role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

export function TextField(props: TextFieldProps) {
  return props.appearance === 'agent' ? (
    <TextFieldAgent {...props} />
  ) : (
    <StandardTextField {...props} />
  );
}

TextField.Input = TextFieldInput;
