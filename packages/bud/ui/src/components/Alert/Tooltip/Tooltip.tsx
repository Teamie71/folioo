import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEventHandler,
  type PointerEvent,
  type PointerEventHandler,
  type ReactElement,
} from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './Tooltip.css';

export type TooltipPlacement = 'top' | 'bottom';
export type TooltipAlign = 'start' | 'center' | 'end';

/** 렌더 함수가 버튼이나 링크에 모두 전달하는 속성. */
export type TooltipTriggerProps = {
  ref: (element: HTMLElement | null) => void;
  'aria-describedby': string;
  onFocus: FocusEventHandler<HTMLElement>;
  onBlur: FocusEventHandler<HTMLElement>;
  onPointerEnter: PointerEventHandler<HTMLElement>;
  onPointerLeave: PointerEventHandler<HTMLElement>;
  onPointerCancel: PointerEventHandler<HTMLElement>;
};

export type TooltipProps = {
  label: string;
  trigger: (props: TooltipTriggerProps) => ReactElement;
  /** 선호 위치. 공간이 부족하면 반대쪽을 확인한다. 기본 top. */
  placement?: TooltipPlacement;
  /** 트리거 기준 가로 정렬. 기본 center. */
  align?: TooltipAlign;
  /** 지도 조작이나 연결된 메뉴가 열려 있을 때 표시를 멈춘다. */
  disabled?: boolean;
  /**
   * 말풍선 위로 포인터를 옮겼을 때 표시를 유지할지 여부.
   * 세로로 밀집된 아이콘 레일처럼 말풍선이 인접 트리거와 겹칠 때는 `false`로 두어 포인터를 통과시킨다.
   * @default true
   */
  interactive?: boolean;
  /** 트리거에 연결된 기존 설명 ID가 있으면 함께 전달한다. */
  'aria-describedby'?: string;
};

function contains(element: HTMLElement | null, target: EventTarget | null): boolean {
  const NodeType = element?.ownerDocument.defaultView?.Node;
  return !!NodeType && target instanceof NodeType && !!element?.contains(target);
}

function clamp(value: number, start: number, end: number) {
  return Math.max(start, Math.min(value, end));
}

function positionTooltip(
  view: Window,
  anchor: HTMLElement,
  bubble: HTMLElement,
  placement: TooltipPlacement,
  align: TooltipAlign,
) {
  const viewport = view.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  const width = viewport?.width ?? view.document.documentElement.clientWidth;
  const height = viewport?.height ?? view.document.documentElement.clientHeight;
  const right = left + width;
  const bottom = top + height;
  const anchorRect = anchor.getBoundingClientRect();

  // 가상 요소의 높이가 트리거 간격과 화면 여백에 사용하는 spacing.xs다.
  const spacing = Number.parseFloat(view.getComputedStyle(bubble, '::before').height) || 0;
  bubble.style.maxWidth = `${Math.max(0, width - spacing * 2)}px`;
  const measured = bubble.getBoundingClientRect();
  const above = anchorRect.top - top - spacing * 2;
  const below = bottom - anchorRect.bottom - spacing * 2;
  let side = placement;
  if (placement === 'top' && above < measured.height && below > above) side = 'bottom';
  if (placement === 'bottom' && below < measured.height && above > below) side = 'top';

  const rtl = view.getComputedStyle(anchor).direction === 'rtl';
  const start = rtl ? anchorRect.right - measured.width : anchorRect.left;
  const end = rtl ? anchorRect.left : anchorRect.right - measured.width;
  const center = anchorRect.left + (anchorRect.width - measured.width) / 2;
  const x = align === 'start' ? start : align === 'end' ? end : center;
  const y =
    side === 'top' ? anchorRect.top - spacing - measured.height : anchorRect.bottom + spacing;

  bubble.dataset.placement = side;
  bubble.style.left = `${clamp(x, left + spacing, right - spacing - measured.width)}px`;
  bubble.style.top = `${clamp(y, top + spacing, bottom - spacing - measured.height)}px`;

  const anchorVisible =
    anchorRect.width > 0 &&
    anchorRect.height > 0 &&
    anchorRect.right > left &&
    anchorRect.left < right &&
    anchorRect.bottom > top &&
    anchorRect.top < bottom;
  bubble.style.visibility = anchorVisible ? 'visible' : 'hidden';
}

export function Tooltip({
  label,
  trigger,
  placement = 'top',
  align = 'center',
  disabled = false,
  interactive = true,
  'aria-describedby': describedBy,
}: TooltipProps) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = !disabled && !!anchor && (hovered || focused);

  useEffect(() => {
    if (disabled) {
      setHovered(false);
      setFocused(false);
    }
  }, [disabled]);

  useLayoutEffect(() => {
    const bubble = bubbleRef.current;
    const view = anchor?.ownerDocument.defaultView;
    if (!open || !anchor || !bubble || !view) return;

    // 포커스를 트리거에 둔 채 말풍선을 상위 레이어에 표시한다.
    bubble.showPopover?.();
    const update = () => positionTooltip(view, anchor, bubble, placement, align);
    update();

    const observer = new view.ResizeObserver(update);
    observer.observe(anchor);
    observer.observe(bubble);
    const viewport = view.visualViewport;
    view.addEventListener('scroll', update, true);
    view.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    viewport?.addEventListener('resize', update);

    return () => {
      observer.disconnect();
      view.removeEventListener('scroll', update, true);
      view.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      viewport?.removeEventListener('resize', update);
      bubble.hidePopover?.();
      bubble.style.removeProperty('visibility');
    };
  }, [open, anchor, placement, align, label]);

  useEffect(() => {
    if (!open || !anchor) return;
    const document = anchor.ownerDocument;
    const dismiss = () => {
      setHovered(false);
      setFocused(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== 'Escape') return;
      if (contains(anchor, event.target)) {
        event.preventDefault();
        event.stopPropagation();
      }
      dismiss();
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!contains(anchor, event.target) && !contains(bubbleRef.current, event.target)) dismiss();
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('dragstart', dismiss, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('dragstart', dismiss, true);
    };
  }, [open, anchor]);

  const onPointerEnter = (event: PointerEvent<HTMLElement>) => {
    if (!disabled && event.pointerType !== 'touch' && event.buttons === 0) setHovered(true);
  };
  const onPointerLeave = (event: PointerEvent<HTMLElement>) => {
    if (
      !contains(anchor, event.relatedTarget) &&
      (!interactive || !contains(bubbleRef.current, event.relatedTarget))
    ) {
      setHovered(false);
    }
  };
  const onPointerCancel = () => setHovered(false);

  return (
    <>
      {trigger({
        ref: setAnchor,
        'aria-describedby': describedBy ? `${describedBy} ${id}` : id,
        onFocus: (event) => {
          if (!disabled && event.currentTarget.matches(':focus-visible')) setFocused(true);
        },
        onBlur: () => setFocused(false),
        onPointerEnter,
        onPointerLeave,
        onPointerCancel,
      })}
      <span
        ref={bubbleRef}
        id={id}
        role="tooltip"
        popover="manual"
        hidden={!open}
        className={cx(styles.root, !interactive && styles.nonInteractive)}
        onPointerEnter={interactive ? onPointerEnter : undefined}
        onPointerLeave={interactive ? onPointerLeave : undefined}
        onPointerCancel={interactive ? onPointerCancel : undefined}
      >
        {label}
      </span>
    </>
  );
}
