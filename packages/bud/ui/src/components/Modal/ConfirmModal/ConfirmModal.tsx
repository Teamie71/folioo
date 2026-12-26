import { CloseIcon, ErrorIcon } from '@bud-design/icons';
import * as Dialog from '@radix-ui/react-dialog';
import { useRef, useState } from 'react';

import { ActionButton, IconButton } from '../../Button';
import { cx } from '../../../utils/cx';
import { description as descriptionStyle, title as titleStyle } from '../Modal/Modal.css';
import * as styles from './ConfirmModal.css';

export interface ConfirmModalProps {
  title: string;
  showDescription?: boolean;
  description?: string;
  showCloseButton?: boolean;
  /** 호출 화면에서 패널의 크기나 여백을 지정할 때 사용한다. */
  panelClassName?: string;
  confirmLabel: string;
  confirmButtonColor?: 'primary' | 'default';
  cancelLabel?: string;

  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => boolean | void | Promise<boolean | void>;
  onCancel?: () => void;
  errorMessage?: string;
  lockWhilePending?: boolean;
}

export function ConfirmModal({
  open,
  onOpenChange,
  title,
  showDescription = false,
  description,
  showCloseButton = true,
  panelClassName,
  confirmLabel,
  confirmButtonColor = 'primary',
  cancelLabel = '취소',
  errorMessage,
  lockWhilePending = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const confirming = useRef(false);
  const [isPending, setIsPending] = useState(false);

  const hasDescription = showDescription && Boolean(description);
  const isDismissLocked = isPending && lockWhilePending;
  const showError = Boolean(errorMessage) && !isPending;

  async function handleConfirm() {
    const confirmedPanel = contentRef.current;
    if (!confirmedPanel || confirming.current) return;

    confirming.current = true;
    setIsPending(true);

    try {
      const result = await onConfirm();
      if (result !== false && contentRef.current === confirmedPanel) onOpenChange(false);
    } catch {
    } finally {
      confirming.current = false;
      setIsPending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay ref={overlayRef} className={styles.overlay}>
          <Dialog.Content
            ref={contentRef}
            className={cx(styles.panel, panelClassName)}
            aria-busy={isPending || undefined}
            {...(!hasDescription && { 'aria-describedby': undefined })}
            onPointerDownOutside={(event) => {
              const isBackdrop = event.detail.originalEvent.target === overlayRef.current;
              if (!isBackdrop || (confirming.current && lockWhilePending)) {
                event.preventDefault();
              }
            }}
            onOpenAutoFocus={() => {
              const active = document.activeElement;
              previousFocus.current = active instanceof HTMLElement ? active : null;
            }}
            onCloseAutoFocus={(event) => {
              const previous = previousFocus.current;
              previousFocus.current = null;
              if (!previous?.isConnected) return;

              event.preventDefault();
              previous.focus({ preventScroll: true });
            }}
            onEscapeKeyDown={(event) => {
              if (confirming.current && lockWhilePending) {
                event.preventDefault();
                return;
              }

              onCancel?.();
            }}
          >
            <div className={styles.header}>
              {showError && (
                <ErrorIcon
                  color="error"
                  className={styles.errorIcon}
                  aria-hidden="true"
                  focusable={false}
                />
              )}
              <div className={styles.message}>
                <Dialog.Title className={titleStyle}>{title}</Dialog.Title>
                {hasDescription && (
                  <Dialog.Description className={descriptionStyle}>
                    {description}
                  </Dialog.Description>
                )}
              </div>
            </div>

            <div className={styles.footer}>
              {showError && (
                <p className={styles.error} role="alert">
                  {errorMessage}
                </p>
              )}
              <div className={styles.actions}>
                <Dialog.Close asChild>
                  <ActionButton
                    size="modal"
                    variant="neutralOutline"
                    className={styles.outlineActionButton}
                    disabled={isDismissLocked}
                    onClick={onCancel}
                  >
                    {cancelLabel}
                  </ActionButton>
                </Dialog.Close>
                <ActionButton
                  size="modal"
                  variant={confirmButtonColor === 'primary' ? 'primary' : 'neutralOutline'}
                  className={
                    confirmButtonColor === 'primary'
                      ? styles.actionButton
                      : styles.outlineActionButton
                  }
                  data-pending={isPending || undefined}
                  loading={isPending}
                  onClick={handleConfirm}
                >
                  {confirmLabel}
                </ActionButton>
              </div>
            </div>

            {showCloseButton && (
              <Dialog.Close asChild>
                <IconButton
                  size="s"
                  className={styles.closeButton}
                  aria-label="닫기"
                  disabled={isDismissLocked}
                  icon={<CloseIcon />}
                  onClick={onCancel}
                />
              </Dialog.Close>
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
