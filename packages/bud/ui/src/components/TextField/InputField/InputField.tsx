import { type ComponentProps, useId } from 'react';

import * as styles from './InputField.css';
import { InputFieldZoom, type InputFieldZoomProps } from './InputFieldZoom';

type InputFieldState =
  { state?: 'default'; errorMessage?: never } | { state: 'invalid'; errorMessage: string };

type EditableInputFieldProps = Omit<
  ComponentProps<'input'>,
  'id' | 'className' | 'children' | 'required' | 'aria-invalid'
> &
  InputFieldState & {
    showValue?: false;
  };

type DisplayInputFieldProps = {
  showValue: true;
  value?: string;
  state?: 'default';
  errorMessage?: never;
};

type TextInputFieldProps = {
  appearance?: 'text';
  id?: string;
  className?: string;
  label: string;
  required?: boolean;
} & (EditableInputFieldProps | DisplayInputFieldProps);

export type InputFieldProps = TextInputFieldProps | InputFieldZoomProps;

export function InputField(props: InputFieldProps) {
  return props.appearance === 'zoom' ? (
    <InputFieldZoom {...props} />
  ) : (
    <TextInputField {...props} />
  );
}

function TextInputField({
  appearance: _appearance,
  id,
  className,
  label,
  required = true,
  state = 'default',
  errorMessage,
  showValue,
  ...inputProps
}: TextInputFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const labelId = `${fieldId}-label`;
  const isInvalid = state === 'invalid';
  const errorId = isInvalid && errorMessage ? `${fieldId}-error` : undefined;
  const describedBy = 'aria-describedby' in inputProps ? inputProps['aria-describedby'] : undefined;
  const descriptionIds = [describedBy, errorId].filter(Boolean).join(' ') || undefined;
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
      className={[styles.field, className].filter(Boolean).join(' ')}
      role={showValue ? 'group' : undefined}
      aria-labelledby={showValue ? labelId : undefined}
    >
      <div className={styles.header}>
        {showValue ? (
          <span id={labelId} className={styles.label}>
            {labelContent}
          </span>
        ) : (
          <label htmlFor={fieldId} className={styles.label}>
            {labelContent}
          </label>
        )}
        {errorId && (
          <p id={errorId} className={styles.error}>
            {errorMessage}
          </p>
        )}
      </div>

      {showValue ? (
        <div id={fieldId} className={styles.value}>
          {inputProps.value ?? ''}
        </div>
      ) : (
        <input
          type="text"
          {...inputProps}
          id={fieldId}
          className={styles.input}
          required={required}
          aria-invalid={isInvalid || undefined}
          aria-describedby={descriptionIds}
        />
      )}
    </div>
  );
}
