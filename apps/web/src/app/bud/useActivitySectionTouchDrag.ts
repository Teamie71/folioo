import { useEffect, useRef, type PointerEvent } from 'react';

const LONG_PRESS_MS = 180;
const SCROLL_CANCEL_PX = 28;

type Handlers = {
  onStart: (sectionId: number) => void;
  onMove: (x: number, y: number) => void;
  onDrop: (x: number, y: number) => void;
  onCancel: () => void;
};

type Press = {
  id: number;
  x: number;
  y: number;
  timer: number;
  element: HTMLElement;
  dragging: boolean;
};

export function useActivitySectionTouchDrag(
  editor: React.RefObject<HTMLDivElement | null>,
  { onStart, onMove, onDrop, onCancel }: Handlers,
) {
  const press = useRef<Press | null>(null);

  useEffect(() => {
    const element = editor.current;
    if (!element) return;
    const onTouchMove = (event: TouchEvent) => {
      if (press.current?.dragging && event.cancelable) event.preventDefault();
    };
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      element.removeEventListener('touchmove', onTouchMove);
      if (press.current) window.clearTimeout(press.current.timer);
    };
  }, [editor]);

  function reset() {
    const current = press.current;
    if (!current) return;
    press.current = null;
    window.clearTimeout(current.timer);
    if (current.element.hasPointerCapture(current.id))
      current.element.releasePointerCapture(current.id);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (
      event.pointerType !== 'touch' ||
      !event.isPrimary ||
      press.current ||
      !(event.target instanceof Element) ||
      event.target.closest('button, a, input, textarea, [role=menuitem]')
    )
      return;
    const heading = event.target.closest<HTMLElement>('[data-section-heading]');
    const section = heading?.closest<HTMLElement>('[data-activity-section]');
    if (!heading || !section || !event.currentTarget.contains(section)) return;

    const id = event.pointerId;
    const x = event.clientX;
    const y = event.clientY;
    const timer = window.setTimeout(() => {
      if (press.current?.id !== id) return;
      press.current.dragging = true;
      onStart(Number(section.dataset.activityBlock));
      onMove(x, y);
    }, LONG_PRESS_MS);
    press.current = { id, x, y, timer, element: heading, dragging: false };
    heading.setPointerCapture(id);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    if (current.dragging) {
      event.preventDefault();
      onMove(event.clientX, event.clientY);
    } else if (
      Math.hypot(event.clientX - current.x, event.clientY - current.y) >
      SCROLL_CANCEL_PX
    ) {
      reset();
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    reset();
    if (current.dragging) {
      event.preventDefault();
      event.stopPropagation();
      onDrop(event.clientX, event.clientY);
    }
  }

  function onPointerCancel(event: PointerEvent<HTMLDivElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    reset();
    if (current.dragging) onCancel();
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
