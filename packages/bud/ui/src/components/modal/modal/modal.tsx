import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef } from 'react';

import CloseIcon from '../../../../../../../apps/web/src/components/icons/CloseIcon';

import * as styles from './modal.css';

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  showDescription?: boolean;
  description?: string;
  dismiss?: 'default' | 'auto';
}

const AUTO_DISMISS_MS = 1000;

export function Modal({
  open,
  onOpenChange,
  title,
  showDescription = false,
  description,
  dismiss = 'default',
}: ModalProps) {
  const isAuto = dismiss === 'auto';
  const hasDescription = showDescription && Boolean(description);
  const latestOnOpenChange = useRef(onOpenChange);
  const previousFocus = useRef<HTMLElement | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    latestOnOpenChange.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    if (!open || !isAuto) return;

    const timer = window.setTimeout(() => {
      latestOnOpenChange.current(false);
    }, AUTO_DISMISS_MS);

    return () => window.clearTimeout(timer);
  }, [isAuto, open]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay ref={overlayRef} className={styles.overlay}>
          <Dialog.Content
            className={styles.panel}
            {...(!hasDescription && { 'aria-describedby': undefined })}
            onPointerDownOutside={(event) => {
              const isBackdrop = event.detail.originalEvent.target === overlayRef.current;
              if (isAuto || !isBackdrop || !window.matchMedia(styles.mobile).matches) {
                event.preventDefault();
              }
            }}
            onEscapeKeyDown={(event) => {
              if (isAuto) event.preventDefault();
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
          >
            <Dialog.Title className={styles.title}>{title}</Dialog.Title>
            {hasDescription && (
              <Dialog.Description className={styles.description}>{description}</Dialog.Description>
            )}
            {!isAuto && (
              <Dialog.Close className={styles.desktopClose} aria-label="닫기">
                <CloseIcon aria-hidden="true" focusable={false} />
              </Dialog.Close>
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
