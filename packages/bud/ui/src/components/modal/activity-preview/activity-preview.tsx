import * as Dialog from '@radix-ui/react-dialog';
import { Children, type ReactNode, useRef } from 'react';

import ActivityPreviewArrowIcon from '../../../../../../../apps/web/src/components/icons/ActivityPreviewArrowIcon';
import CloseIcon from '../../../../../../../apps/web/src/components/icons/CloseIcon';

import * as styles from './activity-preview.css';

export interface ActivityPreviewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children?: ReactNode;
  showPrevious?: boolean;
  showNext?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
}

export interface ActivityPreviewItem {
  id: string;
  text: string;
  children?: readonly ActivityPreviewItem[];
}

export interface ActivityPreviewSectionProps {
  title: string;
  items: readonly ActivityPreviewItem[];
}

export function ActivityPreview({
  open,
  onOpenChange,
  title,
  children,
  onPrevious,
  onNext,
  showPrevious = onPrevious != null,
  showNext = onNext != null,
}: ActivityPreviewProps) {
  const previousFocus = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const goPrevious = showPrevious ? onPrevious : undefined;
  const goNext = showNext ? onNext : undefined;

  function navigate(action: () => void) {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    titleRef.current?.focus({ preventScroll: true });
    action();
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
      {open && (
        <div className={styles.backdrop} aria-hidden="true" onClick={() => onOpenChange(false)} />
      )}

      <Dialog.Content
        className={styles.layout}
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          const active = document.activeElement;
          previousFocus.current = active instanceof HTMLElement ? active : null;
          event.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const previous = previousFocus.current;
          previousFocus.current = null;
          if (previous?.isConnected && document.activeElement === document.body) {
            previous.focus({ preventScroll: true });
          }
        }}
        onKeyDown={(event) => {
          if (
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          ) {
            return;
          }

          const target = event.target;
          if (
            target instanceof HTMLElement &&
            (target.isContentEditable || target.closest('input, textarea, select'))
          ) {
            return;
          }

          const action =
            event.key === 'ArrowLeft'
              ? goPrevious
              : event.key === 'ArrowRight'
                ? goNext
                : undefined;
          if (!action) return;

          event.preventDefault();
          navigate(action);
        }}
      >
        {goPrevious && <NavButton direction="previous" onClick={() => navigate(goPrevious)} />}

        <div className={styles.panel}>
          <Dialog.Title ref={titleRef} className={styles.title} tabIndex={-1}>
            {title}
          </Dialog.Title>
          {Children.toArray(children).length > 0 && (
            <div ref={bodyRef} className={styles.body} tabIndex={0}>
              {children}
            </div>
          )}
          <Dialog.Close className={styles.closeButton} aria-label="닫기">
            <CloseIcon aria-hidden="true" focusable={false} />
          </Dialog.Close>
        </div>

        {goNext && <NavButton direction="next" onClick={() => navigate(goNext)} />}
      </Dialog.Content>
    </Dialog.Root>
  );
}

function NavButton({
  direction,
  onClick,
}: {
  direction: 'previous' | 'next';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.navButton} ${styles.navDirections[direction]}`}
      aria-label={direction === 'previous' ? '이전 활동' : '다음 활동'}
      onClick={onClick}
    >
      <ActivityPreviewArrowIcon aria-hidden="true" focusable={false} />
    </button>
  );
}

function renderItems(items: readonly ActivityPreviewItem[]) {
  const entries = items.flatMap(({ id, text, children }) => {
    const content = text.trim() ? text : null;
    const nested = children ? renderItems(children) : null;
    if (!content && !nested) return [];

    return [
      <li className={content ? undefined : styles.untitledItem} key={id}>
        {content}
        {nested}
      </li>,
    ];
  });

  return entries.length > 0 ? <ul className={styles.items}>{entries}</ul> : null;
}

export function ActivityPreviewSection({ title, items }: ActivityPreviewSectionProps) {
  const list = renderItems(items);
  if (!title.trim() && !list) return null;

  return (
    <section className={styles.section}>
      {title.trim() && <h3 className={styles.sectionTitle}>{title}</h3>}
      {list}
    </section>
  );
}
