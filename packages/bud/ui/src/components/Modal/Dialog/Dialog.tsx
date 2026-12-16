import { CloseIcon } from '@bud-design/icons';
import * as RadixDialog from '@radix-ui/react-dialog';
import { type ReactNode, useCallback, useRef } from 'react';

import { close as closeStyle, overlay } from '../Modal/Modal.css';
import * as styles from './Dialog.css';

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
  const overlayClassName =
    layout === 'kakao-connect' ? `${overlay} ${styles.kakaoConnectOverlay}` : overlay;
  const previousFocus = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const hasBody = children != null;
  const hasFooter = footer != null;

  const observePanel = useCallback(
    (panel: HTMLDivElement | null) => {
      const header = headerRef.current;
      const footer = footerRef.current;
      if (!panel || !header) return;

      function update() {
        if (!panel || !header) return;

        const { paddingBlockStart, paddingBlockEnd, rowGap } = getComputedStyle(panel);
        const gapCount = Number(hasBody) + Number(hasFooter);
        const availableHeight =
          panel.clientHeight -
          parseFloat(paddingBlockStart) -
          parseFloat(paddingBlockEnd) -
          parseFloat(rowGap) * gapCount;
        const bodyHeight = availableHeight - header.offsetHeight - (footer?.offsetHeight ?? 0);

        panel.toggleAttribute('data-scroll-panel', Math.round(bodyHeight) < Number(hasBody));
      }

      update();

      const observer = new ResizeObserver(update);
      observer.observe(panel);
      observer.observe(header);
      if (footer) observer.observe(footer);

      return () => observer.disconnect();
    },
    [hasBody, hasFooter],
  );

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlayClassName}>
          <RadixDialog.Content
            ref={observePanel}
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
            <div ref={headerRef} className={styles.header}>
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

            {hasBody && (
              <div className={`${styles.body} ${styles.bodies[layout]}`} tabIndex={0}>
                {children}
              </div>
            )}

            {hasFooter && (
              <div ref={footerRef} className={styles.footer}>
                {footer}
              </div>
            )}
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
