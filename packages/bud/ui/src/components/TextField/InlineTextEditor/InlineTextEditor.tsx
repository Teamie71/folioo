import { EditIcon, RewardCheckIcon } from '@bud-design/icons';
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { cx } from '../../../utils/cx';
import { IconButton } from '../../Button/IconButton/IconButton';
import * as styles from './InlineTextEditor.css';

export type InlineTextEditorMode = 'display' | 'edit';

type InlineTextEditorLayout =
  | { size?: 'm'; width?: 'fixed'; device?: 'pc' | 'mobile' }
  | { size: 'l'; width: 'hug'; device?: 'pc' };

type InlineTextEditorBaseProps = {
  className?: string;
  label: string;
  value: string;
  mode?: InlineTextEditorMode;
  /** 수정 버튼을 보여 주는 때. hover가 없는 터치 기기에서는 항상 보인다. */
  editButton?: 'hover' | 'always';
  maxLength?: number;
  onModeChange?: (mode: InlineTextEditorMode) => void;
  onSave: (value: string) => boolean | void | Promise<boolean | void>;
};

export type InlineTextEditorProps = InlineTextEditorBaseProps & InlineTextEditorLayout;

type EditControlProps = Pick<
  InlineTextEditorBaseProps,
  'label' | 'value' | 'maxLength' | 'onSave'
> & {
  className: string;
  hug: boolean;
  device: 'pc' | 'mobile';
  onFinish: (shouldRestoreFocus: boolean) => void;
};

function EditControl({
  className,
  label,
  value,
  maxLength,
  hug,
  device,
  onSave,
  onFinish,
}: EditControlProps) {
  const [draft, setDraft] = useState(value);
  const [isSaving, setIsSaving] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const pending = useRef(false);

  const nextValue = draft.trim();
  const canSave =
    nextValue.length > 0 && (maxLength === undefined || nextValue.length <= maxLength);

  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const ownerWindow = row?.ownerDocument.defaultView;
    if (!row || !ownerWindow) return;

    function handleEscape(event: globalThis.KeyboardEvent) {
      if (
        event.key !== 'Escape' ||
        !(event.target instanceof Node) ||
        !row?.contains(event.target)
      ) {
        return;
      }

      event.stopPropagation();
      if (event.isComposing || composing.current) return;
      event.preventDefault();
      if (!pending.current) onFinish(true);
    }

    ownerWindow.addEventListener('keydown', handleEscape, true);
    return () => ownerWindow.removeEventListener('keydown', handleEscape, true);
  }, [onFinish]);

  async function save() {
    if (!canSave || pending.current || composing.current) return;
    if (nextValue === value) {
      onFinish(true);
      return;
    }

    pending.current = true;
    setIsSaving(true);
    try {
      const accepted = await onSave(nextValue);
      const row = rowRef.current;
      if (accepted !== false && row?.isConnected) {
        onFinish(row.contains(row.ownerDocument.activeElement));
      }
    } catch {
      return;
    } finally {
      pending.current = false;
      setIsSaving(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (
      event.key !== 'Enter' ||
      event.nativeEvent.isComposing ||
      composing.current ||
      event.keyCode === 229
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    void save();
  }

  return (
    <div ref={rowRef} className={className} data-mode="edit" aria-busy={isSaving || undefined}>
      <div
        className={cx(styles.field, device === 'mobile' && styles.mobileField, !hug && styles.fill)}
        data-editing=""
      >
        {device !== 'mobile' && (
          <span
            className={cx(styles.value, styles.measure, hug && styles.singleLineValue)}
            aria-hidden="true"
          >
            {(hug ? draft : value) || '\u00a0'}
          </span>
        )}
        <input
          ref={inputRef}
          type="text"
          className={styles.input}
          aria-label={label}
          value={draft}
          maxLength={maxLength}
          readOnly={isSaving}
          onChange={(event) => setDraft(event.currentTarget.value)}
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
      </div>
      <IconButton
        size="hug"
        className={cx(styles.button[device], styles.doneButton)}
        aria-label={`${label} 저장`}
        icon={<RewardCheckIcon className={styles.doneIcon} />}
        disabled={!canSave}
        aria-disabled={isSaving || undefined}
        tabIndex={isSaving ? -1 : undefined}
        onClick={() => void save()}
      />
    </div>
  );
}

export function InlineTextEditor({
  className,
  label,
  value,
  mode,
  editButton = 'hover',
  maxLength,
  onModeChange,
  onSave,
  size = 'm',
  width = 'fixed',
  device = 'pc',
}: InlineTextEditorProps) {
  const [internalMode, setInternalMode] = useState<InlineTextEditorMode>('display');
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const currentMode = mode ?? internalMode;
  const hug = width === 'hug';
  const layout = device === 'mobile' ? 'mobile' : width;
  const rowClassName = cx(styles.row, styles.size[size], styles.layout[layout], className);

  function changeMode(nextMode: InlineTextEditorMode) {
    if (mode === undefined) setInternalMode(nextMode);
    onModeChange?.(nextMode);
  }

  function finishEditing(shouldRestoreFocus: boolean) {
    restoreFocus.current = shouldRestoreFocus;
    changeMode('display');
  }

  useLayoutEffect(() => {
    if (currentMode === 'display' && restoreFocus.current) {
      restoreFocus.current = false;
      editButtonRef.current?.focus({ preventScroll: true });
    }
  }, [currentMode]);

  if (currentMode === 'edit') {
    return (
      <EditControl
        className={rowClassName}
        label={label}
        value={value}
        maxLength={maxLength}
        hug={hug}
        device={device}
        onSave={onSave}
        onFinish={finishEditing}
      />
    );
  }

  return (
    <div className={rowClassName} data-mode="display">
      <div
        className={cx(styles.field, device === 'mobile' && styles.mobileField, !hug && styles.fill)}
      >
        <span className={cx(styles.value, hug && styles.singleLineValue)}>{value || '\u00a0'}</span>
      </div>
      <IconButton
        ref={editButtonRef}
        size="hug"
        className={cx(
          styles.button[device],
          styles.editButton,
          editButton === 'hover' && styles.editButtonOnHover,
        )}
        aria-label={`${label} 수정`}
        icon={<EditIcon className={styles.pencil} />}
        onClick={() => changeMode('edit')}
      />
    </div>
  );
}
