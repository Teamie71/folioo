import { ChatAttachmentIcon, FileUploadIcon } from '@bud-design/icons';
import { useEffect, useImperativeHandle, useRef, type ChangeEvent, type Ref } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import * as styles from './FilesPicker.css';
import {
  validateFileSelection,
  type FilePickerError,
  type FilePickerPolicy,
} from './filePickerPolicy';

export interface FilePickerHandle {
  /** 외부 예시 버튼처럼 사용자가 직접 실행한 이벤트에서 호출한다. */
  open: () => void;
}

type FilePickerAppearance =
  | { appearance?: 'Area'; label?: string; state?: 'Default' }
  | { appearance: 'Icon'; label?: never; state?: 'Default' | 'Hover' };

export type FilePickerProps = FilePickerAppearance & {
  policy: FilePickerPolicy;
  onFilesSelect: (files: File[]) => void;
  onValidationError?: (error: FilePickerError) => void;
  disabled?: boolean;
  className?: string;
  'aria-describedby'?: string;
  ref?: Ref<FilePickerHandle>;
};

export function FilePicker({
  appearance = 'Area',
  label = '클릭하여 파일을 업로드하세요.',
  state = 'Default',
  policy,
  onFilesSelect,
  onValidationError,
  disabled,
  className,
  'aria-describedby': ariaDescribedBy,
  ref,
}: FilePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isArea = appearance === 'Area';

  const open = () => inputRef.current?.click();
  useImperativeHandle(ref, () => ({ open }));

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    const handleCancel = () => triggerRef.current?.focus({ preventScroll: true });
    input.addEventListener('cancel', handleCancel);
    return () => input.removeEventListener('cancel', handleCancel);
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    triggerRef.current?.focus({ preventScroll: true });

    if (files.length === 0) return;

    const error = validateFileSelection(files, policy);
    if (error) {
      onValidationError?.(error);
      return;
    }

    onFilesSelect(files);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={isArea ? undefined : '파일 첨부'}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        onClick={open}
        {...pressEvents({})}
        className={cx(
          styles.root,
          isArea ? styles.area : styles.icon,
          !isArea && state === 'Hover' && styles.iconHover,
          className,
        )}
      >
        {isArea ? (
          <>
            <FileUploadIcon aria-hidden="true" focusable={false} />
            <span className={styles.label}>{label}</span>
          </>
        ) : (
          <ChatAttachmentIcon aria-hidden="true" focusable={false} />
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={policy.accept}
        multiple={policy.maxFiles > 1}
        disabled={disabled}
        onChange={handleChange}
      />
    </>
  );
}
