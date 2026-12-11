import * as Dialog from '@radix-ui/react-dialog';
import { type CSSProperties, type PointerEvent, useRef, useState } from 'react';

import ChatAttachmentIcon from '../../../../../../../apps/web/src/components/icons/ChatAttachmentIcon';
import ChatSendArrowIcon from '../../../../../../../apps/web/src/components/icons/ChatSendArrowIcon';
import CloseIcon from '../../../../../../../apps/web/src/components/icons/CloseIcon';
import RewardCheckIcon from '../../../../../../../apps/web/src/components/icons/RewardCheckIcon';

import * as styles from './bottom-sheet.css';

export type BottomSheetHeight = 'initial' | 'expanded';

export interface BottomSheetMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
}

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  showCloseButton?: boolean;
}

type RewardSheetProps = SheetProps & {
  variant: 'reward';
  title: string;
  message: string;
  validityMessage?: string;
  label?: string;
  onAction?: () => void;
};

type AgentSheetProps = SheetProps & {
  variant: 'agent';
  height?: BottomSheetHeight;
  onHeightChange?: (height: BottomSheetHeight) => void;
};

type PreparingSheetProps = AgentSheetProps & {
  content?: 'preparing';
  feedbackHref?: string;
};

type ChatSheetProps = AgentSheetProps & {
  content: 'chat';
  messages: readonly BottomSheetMessage[];
  onSendMessage: (message: string) => void;
  onAttach?: () => void;
};

export type BottomSheetProps = RewardSheetProps | PreparingSheetProps | ChatSheetProps;

const swipeDistance = 36;
const flickDistance = 8;
const flickVelocity = 0.45;

interface DragStart {
  pointerId: number;
  y: number;
  time: number;
}

export function BottomSheet(props: BottomSheetProps) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={`${styles.overlay} ${styles.dims[props.variant]}`}>
          <SheetPanel {...props} />
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SheetPanel(props: BottomSheetProps) {
  const previousFocus = useRef<HTMLElement | null>(null);
  const drag = useRef<DragStart | null>(null);
  const [snap, setSnap] = useState<BottomSheetHeight>('initial');
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const isAgent = props.variant === 'agent';
  const height = isAgent ? (props.height ?? snap) : 'initial';
  const showCloseButton = props.showCloseButton ?? !isAgent;

  function changeHeight(nextHeight: BottomSheetHeight) {
    if (props.variant !== 'agent' || nextHeight === height) return;
    setSnap(nextHeight);
    props.onHeightChange?.(nextHeight);
  }

  function startDrag(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0) return;

    drag.current = {
      pointerId: event.pointerId,
      y: event.clientY,
      time: event.timeStamp,
    };
    setDragOffset(0);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;

    setDragOffset(event.clientY - start.y);
  }

  function cancelDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;

    drag.current = null;
    setDragOffset(null);
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;

    cancelDrag(event);
    const offset = event.clientY - start.y;
    const distance = Math.abs(offset);
    const duration = Math.max(1, event.timeStamp - start.time);
    const isFlick = distance >= flickDistance && distance / duration >= flickVelocity;
    if (distance < swipeDistance && !isFlick) return;

    if (offset < 0) {
      changeHeight('expanded');
    } else if (isAgent && height === 'expanded') {
      changeHeight('initial');
    } else {
      props.onOpenChange(false);
    }
  }

  let panelStyle: CSSProperties | undefined = isAgent
    ? { height: styles.heights[height] }
    : undefined;
  if (dragOffset !== null) {
    if (isAgent && (height === 'expanded' || dragOffset < 0)) {
      panelStyle = {
        height: `clamp(${styles.heights.initial}, calc(${styles.heights[height]} + ${-dragOffset}px), ${styles.heights.expanded})`,
      };
    } else {
      panelStyle = { ...panelStyle, transform: `translateY(${Math.max(0, dragOffset)}px)` };
    }
  }

  const dragHandlers = {
    onPointerDown: startDrag,
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: cancelDrag,
    onLostPointerCapture: cancelDrag,
  };

  return (
    <Dialog.Content
      className={`${styles.panel} ${styles.surfaces[props.variant]}`}
      style={panelStyle}
      data-dragging={dragOffset !== null || undefined}
      {...(isAgent && { 'aria-describedby': undefined })}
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
        {isAgent ? (
          <>
            <button
              type="button"
              className={styles.handleArea}
              aria-label={height === 'expanded' ? '시트 줄이기' : '시트 펼치기'}
              aria-expanded={height === 'expanded'}
              onClick={(event) => {
                if (event.detail === 0)
                  changeHeight(height === 'expanded' ? 'initial' : 'expanded');
              }}
              {...dragHandlers}
            >
              <span className={styles.handle} aria-hidden="true" />
            </button>
            <Dialog.Title className={styles.agentTitle}>AI 에이전트</Dialog.Title>
          </>
        ) : (
          <div className={styles.handleArea} aria-hidden="true" {...dragHandlers}>
            <span className={styles.handle} />
          </div>
        )}

        {showCloseButton && (
          <Dialog.Close className={styles.closeButton} aria-label="닫기">
            <CloseIcon aria-hidden="true" focusable={false} />
          </Dialog.Close>
        )}
      </div>

      {props.variant === 'reward' ? (
        <RewardContent {...props} />
      ) : props.content === 'chat' ? (
        <AgentChat {...props} />
      ) : (
        <div className={styles.preparingBody} tabIndex={0}>
          <div className={styles.preparingMessage}>
            <p className={styles.preparingTitle}>
              {'경험 정리를 도와주는\nAI 에이전트를 준비 중이에요.'}
            </p>
            {props.feedbackHref && (
              <p className={styles.preparingDescription}>
                경험 정리 과정에서 어렵거나 불편한 점이 있다면
                <br />
                <a className={styles.feedbackLink} href={props.feedbackHref}>
                  피드백
                </a>
                을 통해 알려주세요.
                <br />
                보내주신 의견을 바탕으로 더 나은 서비스를 만들겠습니다.
              </p>
            )}
          </div>
        </div>
      )}
    </Dialog.Content>
  );
}

function RewardContent({
  title,
  message,
  validityMessage,
  label = '확인',
  onAction,
}: RewardSheetProps) {
  return (
    <>
      <div className={styles.rewardBody} tabIndex={0}>
        <div className={styles.rewardHeading}>
          <RewardCheckIcon aria-hidden="true" focusable={false} />
          <Dialog.Title className={styles.rewardTitle}>{title}</Dialog.Title>
        </div>
        <div className={styles.rewardCopy}>
          <Dialog.Description className={styles.rewardMessage}>{message}</Dialog.Description>
          {validityMessage && <p className={styles.validity}>{validityMessage}</p>}
        </div>
      </div>

      <div className={styles.rewardFooter}>
        <Dialog.Close type="button" className={styles.rewardAction} onClick={onAction}>
          {label}
        </Dialog.Close>
      </div>
    </>
  );
}

function AgentChat({ messages, onSendMessage, onAttach }: ChatSheetProps) {
  const [draft, setDraft] = useState('');

  return (
    <>
      <div className={styles.chatBody} role="log" aria-label="대화" tabIndex={0}>
        {messages.map((message) => (
          <p
            key={message.id}
            className={message.sender === 'user' ? styles.userMessage : styles.assistantMessage}
          >
            {message.text}
          </p>
        ))}
      </div>

      <div className={styles.chatFooter}>
        <form
          className={styles.composer}
          onSubmit={(event) => {
            event.preventDefault();
            const message = draft.trim();
            if (!message) return;

            onSendMessage(message);
            setDraft('');
          }}
        >
          {/* TODO: 공통 TextField 컴포넌트가 준비되면 이 입력창을 교체한다. */}
          <input
            className={styles.input}
            type="text"
            aria-label="질문"
            placeholder="질문하세요."
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="button"
            className={styles.attach}
            aria-label="파일 첨부"
            disabled={!onAttach}
            onClick={onAttach}
          >
            <ChatAttachmentIcon aria-hidden="true" focusable={false} />
          </button>
          <button
            type="submit"
            className={styles.send}
            aria-label="보내기"
            disabled={!draft.trim()}
          >
            <ChatSendArrowIcon aria-hidden="true" focusable={false} />
          </button>
        </form>
      </div>
    </>
  );
}
