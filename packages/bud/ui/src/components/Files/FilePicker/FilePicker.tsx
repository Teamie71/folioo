import { ChatAttachmentIcon, FileUploadIcon } from '@bud-design/icons';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ChangeEvent,
  type Ref,
} from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import * as styles from './FilesPicker.css';
import {
  partitionFileSelection,
  validateFileSelection,
  type FilePickerError,
  type FilePickerPolicy,
} from './filePickerPolicy';

export interface FilePickerHandle {
  /** 외부 예시 버튼처럼 사용자가 직접 실행한 이벤트에서 호출한다. */
  open: () => void;
  /** 파일 제거 후 다시 표시된 트리거에 포커스를 둔다. */
  focus: () => void;
}

type FilePickerAppearance =
  | { appearance?: 'Area'; label?: string; state?: 'Default' }
  | { appearance: 'Icon'; label?: never; state?: 'Default' | 'Hover' };

export type FilePickerProps = FilePickerAppearance & {
  policy: FilePickerPolicy;
  /** 이미 첨부된 파일 개수(`partialSelection`에서 남은 슬롯 계산에 사용). @default 0 */
  currentCount?: number;
  /** true이면 유효 파일만 최대 `policy.maxFiles - currentCount`까지 부분 통과시키고 오류도 알린다. @default false */
  partialSelection?: boolean;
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
  currentCount = 0,
  partialSelection = false,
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

  const open = useCallback(() => inputRef.current?.click(), []);
  const focus = useCallback(() => triggerRef.current?.focus({ preventScroll: true }), []);
  useImperativeHandle(ref, () => ({ open, focus }), [open, focus]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    input.addEventListener('cancel', focus);
    return () => input.removeEventListener('cancel', focus);
  }, [focus]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    focus();

    if (files.length === 0) return;

    if (partialSelection) {
      const { accepted, errors } = partitionFileSelection(files, policy, currentCount);
      if (accepted.length > 0) onFilesSelect(accepted);
      if (errors[0]) onValidationError?.(errors[0]);
      return;
    }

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
            <FileUploadIcon color="default" aria-hidden="true" focusable={false} />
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
