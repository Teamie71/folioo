import { ErrorIcon } from '@bud-design/icons';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEventHandler,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../../utils/cx';
import { TextButton } from '../../Button';
import * as motion from './Interaction/ToastMotion.css';
import * as styles from './Toast.css';

export type ToastAppearance = 'floating' | 'agent';
export type ToastPlacement = 'bottomRight' | 'anchor' | 'inline';
export type ToastRole = 'status' | 'alert';

export type ToastAction =
  | {
      /** 액션 버튼 문구 (예: '확인하기') */
      label: string;
      onClick: MouseEventHandler<HTMLButtonElement>;
      href?: undefined;
      disabled?: boolean;
    }
  | {
      /** 액션 링크 문구 (예: '확인하기') */
      label: string;
      /** 지정하면 이동 링크(`<a>`)로 렌더링한다. */
      href: string;
      onClick?: MouseEventHandler<HTMLAnchorElement>;
      disabled?: boolean;
    };

type ToastOwnProps = {
  /**
   * 외형 규격.
   * - `'floating'`: 화면 전역·외부 활동 알림 (패딩 16/32, `border.divider`, 액션 간격 24)
   * - `'agent'`: 에이전트 채팅 입력창 영역 알림 (패딩 12, 테두리 없음, 액션 간격 20 · `anchor` 배치 시 앵커 폭과 뷰포트 가용 폭 추종, `inline` 배치 시 최대 360px)
   * @default 'floating'
   */
  appearance?: ToastAppearance;
  /** 표시 여부. 생략하면 마운트된 동안 표시한다. @default true */
  open?: boolean;
  /** 자동 닫힘 등 표시 상태 변경 알림 */
  onOpenChange?: (open: boolean) => void;
  /** 복사·완료·오류 등 이미 일어난 결과를 알리는 문구 */
  message: ReactNode;
  /** 주의 아이콘 표시 여부 (에이전트 입력 한도·첨부 오류 등). @default false */
  showIcon?: boolean;
  /** 결과 화면 이동 등 선택 액션 ('확인하기' 등) */
  action?: ToastAction;
  /**
   * 자동 닫힘 시간(ms). 지정하면 해당 시간 뒤 `onOpenChange(false)`를 호출한다.
   * 액션이 있는 토스트에 포커스·호버가 있거나 탭이 비활성인 동안 타이머를 멈추고, 복귀 시 다시 센다.
   * @default null
   */
  duration?: number | null;
  /**
   * 보조 기술 알림 역할.
   * 생략하면 `showIcon`이 켜졌을 때 `'alert'`, 그 외에는 `'status'`를 사용한다.
   */
  role?: ToastRole;
  ref?: Ref<HTMLDivElement>;
};

type ToastPlacementProps =
  | {
      /** 화면 우하단(우 20px · 하 24px) 또는 인라인 배치. @default 'bottomRight' */
      placement?: 'bottomRight' | 'inline';
      anchor?: never;
    }
  | {
      /** 기준 요소(채팅 입력창 등) 우측 정렬 · 상단 20px 배치 (`agent`는 앵커 폭과 뷰포트 가용 폭을 따름) */
      placement: 'anchor';
      anchor: RefObject<HTMLElement | null>;
    };

type OwnKeys =
  keyof ToastOwnProps | 'placement' | 'anchor' | 'children' | 'aria-live' | 'aria-atomic';

export type ToastProps = ToastOwnProps &
  ToastPlacementProps &
  Omit<HTMLAttributes<HTMLDivElement>, OwnKeys>;

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function readCssPx(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function animationTimeMs(value: string) {
  return (Number.parseFloat(value) || 0) * (value.endsWith('ms') ? 1 : 1000);
}

function exitFallbackTime(element: HTMLElement) {
  const { animationName, animationDuration, animationDelay } = getComputedStyle(element);
  const durations = animationDuration.split(',').map((value) => animationTimeMs(value.trim()));
  const delays = animationDelay.split(',').map((value) => animationTimeMs(value.trim()));
  const endTimes = animationName
    .split(',')
    .map((name, i) =>
      name.trim() === 'none' ? 0 : durations[i % durations.length]! + delays[i % delays.length]!,
    );

  return Math.max(motion.EXIT_FALLBACK, Math.max(...endTimes) + 50);
}

type AnchorPosition = {
  right: number;
  bottom: number;
  width?: number;
  maxWidth: number;
};

export function Toast(props: ToastProps) {
  const { open = true, placement = 'bottomRight' } = props;
  const isClient = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot);
  const usePortal = placement !== 'inline';

  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const handleExited = useCallback(() => {
    setMounted(false);
  }, []);

  if (!usePortal) {
    if (!open) return null;
    return <ToastSurface {...props} isOpen />;
  }

  if (!mounted || !isClient) return null;

  return <ToastSurface {...props} isOpen={open} onExited={handleExited} />;
}

function ToastSurface(props: ToastProps & { isOpen: boolean; onExited?: () => void }) {
  const {
    appearance = 'floating',
    isOpen,
    onExited,
    onOpenChange,
    message,
    showIcon = false,
    action,
    duration = null,
    role: roleProp,
    placement = 'bottomRight',
    anchor,
    className,
    style,
    ref,
    onMouseEnter,
    onMouseLeave,
    onFocus,
    onBlur,
    onAnimationEnd,
    open: _open,
    ...rest
  } = props;
  void _open;
  const isAgent = appearance === 'agent';

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [anchorPos, setAnchorPos] = useState<AnchorPosition | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (!isOpen) {
      setHovered(false);
      setFocused(false);
    }
  }
  const paused = Boolean(action) && (hovered || focused);

  const onOpenChangeRef = useRef(onOpenChange);
  useLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const setMergedRef = useCallback(
    (node: HTMLDivElement | null) => {
      surfaceRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  useLayoutEffect(() => {
    if (placement !== 'anchor' || !anchor) return;
    const anchorEl = anchor.current;
    if (!anchorEl) return;

    const update = () => {
      if (!anchorEl.isConnected) {
        setAnchorPos(null);
        return;
      }
      const rect = anchorEl.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const edge = readCssPx('--bud-spacing-md', 16);
      const gap = readCssPx('--bud-spacing-lg', 20);
      const right = Math.max(edge, viewportWidth - rect.right);
      const bottom = viewportHeight - rect.top + gap;
      const viewportMaxWidth = Math.max(0, viewportWidth - right - edge);
      if (isAgent) {
        const agentWidth = Math.min(rect.width, viewportMaxWidth);
        setAnchorPos({ right, bottom, width: agentWidth, maxWidth: agentWidth });
      } else {
        setAnchorPos({ right, bottom, maxWidth: viewportMaxWidth });
      }
    };

    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    const observer = new ResizeObserver(update);
    observer.observe(anchorEl);
    observer.observe(document.documentElement);

    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      observer.disconnect();
    };
  }, [placement, anchor, isAgent]);

  const messageKey = typeof message === 'string' || typeof message === 'number' ? message : null;

  useEffect(() => {
    if (!isOpen || duration == null || duration <= 0) return;

    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (paused) return;
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      timer = window.setTimeout(() => {
        onOpenChangeRef.current?.(false);
      }, duration);
    };

    schedule();
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('focus', schedule);
    window.addEventListener('blur', schedule);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('focus', schedule);
      window.removeEventListener('blur', schedule);
    };
  }, [isOpen, duration, paused, messageKey]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (isOpen || !surface || !onExited) return;
    const timer = window.setTimeout(onExited, exitFallbackTime(surface));
    return () => window.clearTimeout(timer);
  }, [isOpen, onExited]);

  const usePortal = placement !== 'inline';
  const role: ToastRole = roleProp ?? (showIcon ? 'alert' : 'status');
  const isAnchor = placement === 'anchor';
  const anchorStyle: CSSProperties | undefined = isAnchor
    ? anchorPos
      ? {
          right: anchorPos.right,
          bottom: anchorPos.bottom,
          width: anchorPos.width,
          maxWidth: anchorPos.maxWidth,
        }
      : { visibility: 'hidden' }
    : undefined;

  const toastNode = (
    <div
      {...rest}
      ref={setMergedRef}
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      aria-atomic="true"
      data-state={usePortal ? (isOpen ? 'open' : 'closed') : undefined}
      inert={usePortal && !isOpen ? true : undefined}
      className={cx(
        styles.root,
        styles.appearance[appearance],
        styles.placement[placement],
        isAgent && placement === 'inline' && styles.agentInline,
        usePortal && motion.toast,
        usePortal && (!action || !isOpen) && styles.nonInteractive,
        className,
      )}
      style={{ ...anchorStyle, ...style }}
      onAnimationEnd={(event) => {
        onAnimationEnd?.(event);
        if (!isOpen && event.target === event.currentTarget) onExited?.();
      }}
      onMouseEnter={(event) => {
        if (isOpen && action) setHovered(true);
        onMouseEnter?.(event);
      }}
      onMouseLeave={(event) => {
        if (action) setHovered(false);
        onMouseLeave?.(event);
      }}
      onFocus={(event) => {
        if (isOpen && action) setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        if (action && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
        onBlur?.(event);
      }}
    >
      {showIcon && (
        <ErrorIcon color="primary" aria-hidden="true" focusable={false} className={styles.icon} />
      )}
      <div className={cx(styles.content, isAgent && styles.contentAgent)}>
        <p className={styles.message}>{message}</p>
        {action &&
          (action.href !== undefined ? (
            <TextButton
              size="m"
              color="primary"
              underline
              href={action.href}
              disabled={action.disabled}
              onClick={action.onClick}
              className={styles.action}
            >
              {action.label}
            </TextButton>
          ) : (
            <TextButton
              size="m"
              color="primary"
              underline
              disabled={action.disabled}
              onClick={action.onClick}
              className={styles.action}
            >
              {action.label}
            </TextButton>
          ))}
      </div>
    </div>
  );

  return usePortal ? createPortal(toastNode, document.body) : toastNode;
}
