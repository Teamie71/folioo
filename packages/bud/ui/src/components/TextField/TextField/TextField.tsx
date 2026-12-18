import {
  type ComponentProps,
  type CSSProperties,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';

import * as styles from './TextField.css';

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

export type TextFieldProps = BoxProps | LineProps;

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

export function TextField(props: TextFieldProps) {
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
        <p id={errorId} className={styles.error} role="alert">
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

TextField.Input = TextFieldInput;
