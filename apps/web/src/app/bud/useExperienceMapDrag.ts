'use client';

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import type { DropKind } from './ExperienceListDrag';

export type MapDropHint = {
  id: string;
  kind: DropKind;
  rect: DOMRect;
};

const holdTime = 350;
const dragThreshold = 6;

export function useExperienceMapDrag(
  resolveDrop: (sourceId: string, x: number, y: number) => MapDropHint | null,
  onDrop: (sourceId: string, target: MapDropHint) => void,
) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hint, setHint] = useState<MapDropHint | null>(null);
  const cancelGesture = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => () => cancelGesture.current?.(), []);

  function start(id: string, event: ReactPointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    if (
      !(event.target instanceof Element) ||
      !event.currentTarget.contains(event.target) ||
      event.target.closest('textarea, [data-map-control]')
    )
      return;

    cancelGesture.current?.();
    suppressClick.current = false;
    const element = event.currentTarget.firstElementChild;
    if (!(element instanceof HTMLElement)) return;
    const source = element;

    const { pointerId, clientX: startX, clientY: startY } = event;
    const touch = event.pointerType === 'touch';
    const ownerWindow = source.ownerDocument.defaultView;
    if (!ownerWindow) return;
    const view = ownerWindow;
    let ghost: HTMLElement | null = null;
    let offsetX = 0;
    let offsetY = 0;

    function activate() {
      const rect = source.getBoundingClientRect();
      const node = source.cloneNode(true) as HTMLElement;
      const width = source.offsetWidth;
      node.style.width = width + 'px';
      node.style.transformOrigin = 'top left';
      node.style.transform = 'scale(' + (width ? rect.width / width : 1) + ')';
      ghost = source.ownerDocument.createElement('div');
      ghost.inert = true;
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, {
        position: 'fixed',
        top: '0',
        left: '0',
        pointerEvents: 'none',
        zIndex: '300',
        opacity: '0.5',
        filter: 'drop-shadow(0 4px 12px rgb(0 0 0 / 15%))',
      });
      ghost.append(node);
      source.ownerDocument.body.append(ghost);
      offsetX = startX - rect.left;
      offsetY = startY - rect.top;
      moveGhost(startX, startY);
      setDraggingId(id);
    }

    function moveGhost(x: number, y: number) {
      if (ghost)
        ghost.style.transform =
          'translate3d(' + (x - offsetX) + 'px,' + (y - offsetY) + 'px,0)';
    }

    const timer = view.setTimeout(activate, holdTime);

    function cleanup() {
      view.clearTimeout(timer);
      view.removeEventListener('pointermove', move);
      view.removeEventListener('pointerup', end);
      view.removeEventListener('pointercancel', cancel);
      view.removeEventListener('blur', cancel);
      ghost?.remove();
      cancelGesture.current = null;
    }

    function cancel() {
      if (ghost) {
        setDraggingId(null);
        setHint(null);
      }
      cleanup();
    }

    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) <= dragThreshold)
          return;
        view.clearTimeout(timer);
        if (touch) {
          cleanup();
          return;
        }
        activate();
      }
      if (e.cancelable) e.preventDefault();
      moveGhost(e.clientX, e.clientY);
      const next = resolveDrop(id, e.clientX, e.clientY);
      setHint((current) =>
        current?.id === next?.id && current?.kind === next?.kind
          ? current
          : next,
      );
    }

    function end(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      if (ghost) {
        suppressClick.current = true;
        const target = resolveDrop(id, e.clientX, e.clientY);
        if (target) onDrop(id, target);
      }
      cancel();
    }

    cancelGesture.current = cleanup;
    view.addEventListener('pointermove', move, { passive: false });
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', cancel);
    view.addEventListener('blur', cancel);
  }

  function consumeClick() {
    const suppressed = suppressClick.current;
    suppressClick.current = false;
    return suppressed;
  }

  function clearSuppressedClick() {
    suppressClick.current = false;
  }

  return { draggingId, hint, start, consumeClick, clearSuppressedClick };
}
