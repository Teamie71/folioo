import * as RadixDialog from '@radix-ui/react-dialog';
import { type ReactNode, useRef } from 'react';

import CloseIcon from '../../../../../../../apps/web/src/components/icons/CloseIcon';

import { close as closeStyle, overlay } from '../modal/modal.css';
import * as styles from './dialog.css';

export type DialogLayout = keyof typeof styles.layouts;

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: DialogLayout;
  title: string;
  description?: string;
  icon?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  layout,
  title,
  description,
  icon,
  children,
  footer,
}: DialogProps) {
  const previousFocus = useRef<HTMLElement | null>(null);

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlay}>
          <RadixDialog.Content
            className={`${styles.panel} ${styles.layouts[layout]}`}
            {...(!description && { 'aria-describedby': undefined })}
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
            <div className={styles.header}>
              {icon != null && (
                <div className={styles.icon} aria-hidden="true">
                  {icon}
                </div>
              )}
              <div className={styles.heading}>
                <RadixDialog.Title className={`${styles.title} ${styles.titles[layout]}`}>
                  {title}
                </RadixDialog.Title>
                {description && (
                  <RadixDialog.Description className={styles.description}>
                    {description}
                  </RadixDialog.Description>
                )}
              </div>
              <RadixDialog.Close
                className={`${closeStyle} ${styles.closeButtons[layout]}`}
                aria-label="닫기"
              >
                <CloseIcon className={styles.closeIcon} aria-hidden="true" focusable={false} />
              </RadixDialog.Close>
            </div>

            {children != null && (
              <div className={`${styles.body} ${styles.bodies[layout]}`} tabIndex={0}>
                {children}
              </div>
            )}

            {footer != null && <div className={styles.footer}>{footer}</div>}
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
