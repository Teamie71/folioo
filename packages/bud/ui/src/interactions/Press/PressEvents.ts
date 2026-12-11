import type { PointerEvent, PointerEventHandler } from 'react';
import { pressedAttribute } from './Press.css';

type PressHandlers<E extends Element> = {
  onPointerDown?: PointerEventHandler<E>;
  onPointerUp?: PointerEventHandler<E>;
  onPointerCancel?: PointerEventHandler<E>;
  onLostPointerCapture?: PointerEventHandler<E>;
};

function startPress(event: PointerEvent<Element>) {
  // 마우스는 CSS :active로 처리한다.
  if (event.pointerType === 'mouse') return;
  event.currentTarget.setAttribute(pressedAttribute, String(event.pointerId));
}

function endPress(event: PointerEvent<Element>) {
  const target = event.currentTarget;
  if (target.getAttribute(pressedAttribute) === String(event.pointerId)) {
    target.removeAttribute(pressedAttribute);
  }
}

/**
 * 터치 눌림 상태를 붙였다 뗀다. 사용처에서 넘긴 핸들러는 그대로 먼저 실행한다.
 * 터치는 암묵적 포인터 캡처로 원래 요소가 끝 이벤트를 받는다. 스크롤로 취소된 경우까지 처리해
 * 버튼이 눌린 채로 남지 않게 한다. 비활성 상태는 CSS가 크기 변화를 막는다.
 */
export function pressEvents<E extends Element>(
  handlers: PressHandlers<E>,
): Required<PressHandlers<E>> {
  return {
    onPointerDown: (event) => {
      handlers.onPointerDown?.(event);
      startPress(event);
    },
    onPointerUp: (event) => {
      handlers.onPointerUp?.(event);
      endPress(event);
    },
    onPointerCancel: (event) => {
      handlers.onPointerCancel?.(event);
      endPress(event);
    },
    onLostPointerCapture: (event) => {
      handlers.onLostPointerCapture?.(event);
      endPress(event);
    },
  };
}
