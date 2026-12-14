import { ChevronRightIcon } from '@bud-design/icons';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './ActionMenu.css';
import * as motion from './Interaction/MenuMotion.css';

export type ActionMenuItem = {
  /** 항목 구분 값(목록 안에서 겹치지 않게). */
  value: string;
  label: ReactNode;
  /** 고르면 실행한다. 실행 뒤 메뉴는 닫히고 포커스는 트리거로 돌아간다. */
  onSelect?: () => void;
  /** 하위 메뉴. 있으면 오른쪽에 꺾쇠가 붙고, 고르면 하위 목록을 연다. */
  submenu?: readonly ActionMenuItem[];
  /** 하위 메뉴 제목(예: 템플릿 선택). */
  submenuTitle?: ReactNode;
};

/** Compact: 경험 메뉴(행 32 · 최소 너비 120). Regular: 상단 프로필 메뉴(행 48 · 최소 너비 180). */
export type ActionMenuDensity = 'compact' | 'regular';
/** cascade: 하위 메뉴를 옆 패널로 연다(PC). inline: 같은 패널에서 다음 목록으로 바꾼다(모바일). */
export type ActionMenuSubmenuMode = 'cascade' | 'inline';
export type ActionMenuSide = 'bottom' | 'top' | 'left' | 'right';
export type ActionMenuAlign = 'start' | 'center' | 'end';

/** trigger 렌더 함수가 버튼에 그대로 펼쳐 넣을 속성. */
export type ActionMenuTriggerProps = {
  ref: (node: HTMLElement | null) => void;
  id: string;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
  'aria-controls'?: string;
  onClick: (event: MouseEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

export type ActionMenuProps = {
  items: readonly ActionMenuItem[];
  /** 메뉴를 여는 버튼. 받은 속성을 버튼에 모두 넘긴다. */
  trigger: (props: ActionMenuTriggerProps) => ReactNode;
  /** 메뉴 제목(caption1 · text/secondary). */
  title?: ReactNode;
  density?: ActionMenuDensity;
  submenuMode?: ActionMenuSubmenuMode;
  /** 트리거 기준으로 여는 쪽. 공간이 모자라면 반대쪽으로 연다. 기본 bottom. */
  side?: ActionMenuSide;
  /** 여는 쪽과 수직인 정렬. 기본 start. */
  align?: ActionMenuAlign;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 메뉴 이름. 둘 다 없으면 트리거 이름을 쓴다. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  className?: string;
  style?: CSSProperties;
};

/** 트리거 · 부모 행과 메뉴 간격(spacing-2xs). */
const GAP = 4;
/** 메뉴와 화면 가장자리 사이 여백(spacing-xs). */
const VIEWPORT_MARGIN = 8;

type Focus = 'first' | 'last' | 'menu' | 'none';
type Position = {
  top: number;
  left: number;
  maxHeight?: number;
  /** 실제로 연 쪽(공간이 모자라 뒤집혔을 수 있다). 모션 방향에 쓴다. */
  side: ActionMenuSide;
  /** 모션 기준점: 트리거(부모 행) 가운데. */
  origin: string;
};
const NO_FOCUS: { focus: Focus } = { focus: 'none' };

function focusInPanel(panel: HTMLDivElement | null, target: HTMLElement | null | undefined) {
  if (!panel || !target) return;
  target.focus({ preventScroll: true });
  if (target === panel) return;

  const top = target.offsetTop;
  const bottom = top + target.offsetHeight;
  if (top < panel.scrollTop) panel.scrollTop = top;
  else if (bottom > panel.scrollTop + panel.clientHeight) {
    panel.scrollTop = bottom - panel.clientHeight;
  }
}

function animationTimeMs(value: string) {
  return (Number.parseFloat(value) || 0) * (value.endsWith('ms') ? 1 : 1000);
}

function exitFallbackTime(surface: HTMLElement) {
  const { animationName, animationDuration, animationDelay } = getComputedStyle(surface);
  const durations = animationDuration.split(',').map((value) => animationTimeMs(value.trim()));
  const delays = animationDelay.split(',').map((value) => animationTimeMs(value.trim()));
  const endTimes = animationName
    .split(',')
    .map((name, i) =>
      name.trim() === 'none' ? 0 : durations[i % durations.length]! + delays[i % delays.length]!,
    );

  // animationend가 먼저 처리될 여유를 두고, 애니메이션이 취소된 경우에만 타이머로 정리한다.
  return Math.max(motion.EXIT_FALLBACK, Math.max(...endTimes) + 50);
}

/** 트리거(또는 부모 행) 옆에 메뉴를 두고, 넘치면 반대쪽으로 뒤집은 뒤 화면 안으로 당긴다. */
function computePosition(
  anchor: DOMRect,
  surface: HTMLElement,
  panel: HTMLElement,
  side: ActionMenuSide,
  align: ActionMenuAlign,
): Position {
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight;
  // 패널 위에 놓인 제목 높이. 옆으로 열 때는 제목이 아니라 패널을 기준 행에 맞춘다.
  const titleOffset = panel.offsetTop;
  const width = surface.offsetWidth;
  // 최대 높이를 걸어 둔 상태에서도 원래 높이를 잰다.
  const height = surface.offsetHeight - panel.clientHeight + panel.scrollHeight;
  const room = viewportHeight - VIEWPORT_MARGIN * 2;
  const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), Math.max(min, max));

  if (side === 'bottom' || side === 'top') {
    const below = viewportHeight - anchor.bottom - GAP - VIEWPORT_MARGIN;
    const above = anchor.top - GAP - VIEWPORT_MARGIN;
    let actual = side;
    if (side === 'bottom' && height > below && above > below) actual = 'top';
    if (side === 'top' && height > above && below > above) actual = 'bottom';
    const space = actual === 'bottom' ? below : above;
    const shown = Math.min(height, space);
    const top = actual === 'bottom' ? anchor.bottom + GAP : anchor.top - GAP - shown;
    const left =
      align === 'start'
        ? anchor.left
        : align === 'end'
          ? anchor.right - width
          : anchor.left + (anchor.width - width) / 2;
    const placedLeft = clamp(left, VIEWPORT_MARGIN, viewportWidth - VIEWPORT_MARGIN - width);
    const originX = clamp(anchor.left + anchor.width / 2 - placedLeft, 0, width);
    return {
      top,
      left: placedLeft,
      maxHeight: height > space ? Math.max(space - titleOffset, 0) : undefined,
      side: actual,
      origin: `${originX}px ${actual === 'bottom' ? '0' : '100%'}`,
    };
  }

  const right = viewportWidth - anchor.right - GAP - VIEWPORT_MARGIN;
  const leftRoom = anchor.left - GAP - VIEWPORT_MARGIN;
  let actual = side;
  if (side === 'right' && width > right && leftRoom > right) actual = 'left';
  if (side === 'left' && width > leftRoom && right > leftRoom) actual = 'right';
  const left = actual === 'right' ? anchor.right + GAP : anchor.left - GAP - width;
  const top =
    align === 'start'
      ? anchor.top - titleOffset
      : align === 'end'
        ? anchor.bottom - height
        : anchor.top + anchor.height / 2 - height / 2;
  const placedTop = clamp(
    top,
    VIEWPORT_MARGIN,
    viewportHeight - VIEWPORT_MARGIN - Math.min(height, room),
  );
  const originY = clamp(anchor.top + anchor.height / 2 - placedTop, 0, height);
  return {
    top: placedTop,
    left: clamp(left, VIEWPORT_MARGIN, viewportWidth - VIEWPORT_MARGIN - width),
    maxHeight: height > room ? Math.max(room - titleOffset, 0) : undefined,
    side: actual,
    origin: `${actual === 'right' ? '0' : '100%'} ${originY}px`,
  };
}

type SurfaceProps = {
  id: string;
  items: readonly ActionMenuItem[];
  title?: ReactNode;
  density: ActionMenuDensity;
  submenuMode: ActionMenuSubmenuMode;
  anchor: () => HTMLElement | null;
  side: ActionMenuSide;
  align: ActionMenuAlign;
  label?: string;
  labelledBy?: string;
  /** 열 때(또는 다시 요청할 때) 포커스를 둘 곳. */
  focusRequest: { focus: Focus };
  onCloseAll: (returnFocus: boolean) => void;
  /** 하위 메뉴만 닫고 부모 행으로 돌아간다. 최상위 메뉴에는 없다. */
  onBack?: () => void;
  /** 닫히는 모션 중. 눌러도 반응하지 않는다. */
  closing?: boolean;
  /** 닫히는 모션이 끝났다. */
  onExited?: () => void;
};

function MenuSurface({
  id,
  items: rootItems,
  title: rootTitle,
  density,
  submenuMode,
  anchor,
  side,
  align,
  label,
  labelledBy,
  focusRequest,
  onCloseAll,
  onBack,
  closing = false,
  onExited,
}: SurfaceProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pointerType = useRef('');
  const [position, setPosition] = useState<Position>();
  const [pendingFocus, setPendingFocus] = useState<Focus | number>(focusRequest.focus);
  /**
   * cascade로 연 하위 메뉴. 요청이 바뀌면 그 하위 메뉴가 포커스를 다시 잡는다.
   * 닫을 때는 closing으로 두고 닫힘 모션이 끝나면 치운다.
   */
  const [sub, setSub] = useState<{
    value: string;
    request: { focus: Focus };
    closing: boolean;
  } | null>(null);
  const openSub = sub && !sub.closing ? sub : null;
  const setOpenSub = (next: { value: string; request: { focus: Focus } } | null) => {
    if (next) setSub({ ...next, closing: false });
    else
      setSub((current) => (current && !current.closing ? { ...current, closing: true } : current));
  };

  const removeClosedSub = useCallback(() => {
    setSub((current) => (current?.closing ? null : current));
  }, []);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!closing || !surface || !onExited) return;
    const timer = window.setTimeout(onExited, exitFallbackTime(surface));
    return () => window.clearTimeout(timer);
  }, [closing, onExited]);
  /** inline으로 들어간 하위 메뉴 경로. */
  const [path, setPath] = useState<readonly string[]>([]);
  const canGoBack = submenuMode === 'inline' && path.length > 0;

  // 같은 하위 메뉴가 열린 채로 키보드 진입을 다시 요청하면 포커스를 다시 잡는다.
  const [lastRequest, setLastRequest] = useState(focusRequest);
  if (lastRequest !== focusRequest) {
    setLastRequest(focusRequest);
    if (focusRequest.focus !== 'none') setPendingFocus(focusRequest.focus);
  }

  let items = rootItems;
  let title = rootTitle;
  for (const key of path) {
    const parent = items.find((item) => item.value === key);
    if (!parent?.submenu) break;
    items = parent.submenu;
    title = parent.submenuTitle;
  }

  const place = useCallback(() => {
    const anchorNode = anchor();
    const surface = surfaceRef.current;
    const panel = panelRef.current;
    if (!anchorNode || !surface || !panel) return;
    setPosition(computePosition(anchorNode.getBoundingClientRect(), surface, panel, side, align));
  }, [anchor, side, align]);

  useLayoutEffect(() => {
    place();
  }, [place, items, title]);

  useEffect(() => {
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [place]);

  // 자리를 잡은 뒤(보이게 된 뒤)에 포커스를 옮긴다.
  useLayoutEffect(() => {
    if (!position || pendingFocus === 'none') return;
    const target =
      typeof pendingFocus === 'number'
        ? itemRefs.current[pendingFocus]
        : pendingFocus === 'first'
          ? (itemRefs.current[0] ?? backRef.current)
          : pendingFocus === 'last'
            ? (itemRefs.current[items.length - 1] ?? backRef.current)
            : panelRef.current;
    focusInPanel(panelRef.current, target);
    setPendingFocus('none');
  }, [position, pendingFocus, items.length]);

  const openSubmenu = (index: number, focus: Focus) => {
    const item = items[index];
    if (!item?.submenu) return;
    if (submenuMode === 'inline') {
      setPath((current) => [...current, item.value]);
      setPendingFocus('first');
      return;
    }
    setOpenSub({ value: item.value, request: { focus } });
  };

  /** inline 하위 목록에서 한 단계 위로 돌아가 들어왔던 행에 포커스를 둔다. */
  const backInline = () => {
    const key = path[path.length - 1];
    let parentItems = rootItems;
    for (const step of path.slice(0, -1)) {
      parentItems = parentItems.find((item) => item.value === step)?.submenu ?? parentItems;
    }
    setPath((current) => current.slice(0, -1));
    setPendingFocus(
      Math.max(
        parentItems.findIndex((item) => item.value === key),
        0,
      ),
    );
  };

  const activate = (index: number, viaKeyboard: boolean) => {
    const item = items[index];
    if (!item) return;
    if (item.submenu) {
      if (submenuMode === 'cascade' && openSub?.value === item.value && !viaKeyboard) {
        if (pointerType.current === 'touch') setOpenSub(null);
        return;
      }
      openSubmenu(index, viaKeyboard ? 'first' : 'none');
      return;
    }
    item.onSelect?.();
    onCloseAll(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rows = itemRefs.current.slice(0, items.length);
    if (backRef.current) rows.unshift(backRef.current);
    const active = document.activeElement;
    const index = rows.findIndex((node) => node != null && node === active);
    const count = rows.length;
    const focusRow = (row: number) => focusInPanel(panelRef.current, rows[row]);
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focusRow(index < 0 ? 0 : (index + 1) % count);
        return;
      case 'ArrowUp':
        event.preventDefault();
        focusRow(index < 0 ? count - 1 : (index - 1 + count) % count);
        return;
      case 'Home':
        event.preventDefault();
        focusRow(0);
        return;
      case 'End':
        event.preventDefault();
        focusRow(count - 1);
        return;
      case 'ArrowRight': {
        const itemIndex = itemRefs.current.findIndex((node) => node != null && node === active);
        if (items[itemIndex]?.submenu) {
          event.preventDefault();
          openSubmenu(itemIndex, 'first');
        }
        return;
      }
      case 'ArrowLeft':
        if (canGoBack) {
          event.preventDefault();
          backInline();
        } else if (onBack) {
          event.preventDefault();
          onBack();
        }
        return;
      case 'Escape':
        event.preventDefault();
        if (canGoBack) backInline();
        else if (onBack) onBack();
        else onCloseAll(true);
        return;
      case 'Tab':
        // 트리거를 기준으로 브라우저의 기본 Tab · Shift+Tab 순서를 이어 간다.
        onCloseAll(true);
    }
  };

  const subIndex = sub ? items.findIndex((item) => item.value === sub.value) : -1;
  const subItem = subIndex >= 0 ? items[subIndex] : undefined;
  const subId = `${id}-sub`;

  return (
    <>
      <div
        ref={surfaceRef}
        className={cx(styles.surface, motion.surface)}
        data-side={position?.side ?? side}
        data-state={closing ? 'closed' : 'open'}
        inert={closing}
        style={{
          top: position?.top ?? 0,
          left: position?.left ?? 0,
          transformOrigin: position?.origin,
          visibility: position ? undefined : 'hidden',
        }}
        // 제목 · 스크롤바를 눌러도 포커스가 메뉴 밖으로 나가지 않게 한다.
        onMouseDown={(event) => {
          // 행은 눌림(:active)이 보이도록 막지 않는다. 행은 눌리면 포커스를 받아도 메뉴 안이다.
          if (!(event.target as Element).closest('[role="menuitem"]')) event.preventDefault();
        }}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && closing) onExited?.();
        }}
      >
        {title != null && <div className={styles.title}>{title}</div>}
        <div
          ref={panelRef}
          id={id}
          role="menu"
          tabIndex={-1}
          aria-label={label}
          aria-labelledby={labelledBy}
          className={styles.panel}
          data-density={density}
          style={
            {
              '--bud-action-menu-max-height':
                position?.maxHeight == null ? undefined : `${position.maxHeight}px`,
            } as CSSProperties
          }
          onKeyDown={onKeyDown}
          onPointerLeave={() => {
            // 하위 메뉴가 없으면 강조를 지운다(포커스를 패널로).
            if (!openSub) panelRef.current?.focus({ preventScroll: true });
          }}
        >
          {canGoBack && (
            <button
              ref={backRef}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={cx(styles.item, motion.item)}
              {...pressEvents<HTMLButtonElement>({})}
              onClick={backInline}
            >
              돌아가기
            </button>
          )}
          {items.map((item, index) => {
            const hasSub = item.submenu != null;
            const expanded =
              submenuMode === 'cascade' && hasSub ? openSub?.value === item.value : undefined;
            return (
              <button
                key={item.value}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={cx(styles.item, motion.item)}
                aria-haspopup={hasSub ? 'menu' : undefined}
                aria-expanded={expanded}
                aria-controls={expanded ? subId : undefined}
                {...pressEvents<HTMLButtonElement>({
                  onPointerDown: (event) => {
                    pointerType.current = event.pointerType;
                  },
                })}
                onPointerMove={(event) => {
                  if (event.pointerType === 'touch') return;
                  if (document.activeElement !== event.currentTarget)
                    event.currentTarget.focus({ preventScroll: true });
                  if (submenuMode !== 'cascade') return;
                  if (hasSub && openSub?.value !== item.value)
                    setOpenSub({ value: item.value, request: { focus: 'none' } });
                  else if (!hasSub && openSub) setOpenSub(null);
                }}
                onClick={(event) => activate(index, event.detail === 0)}
              >
                <span>{item.label}</span>
                {hasSub && <ChevronRightIcon aria-hidden className={styles.chevron} />}
              </button>
            );
          })}
        </div>
      </div>
      {/* 하위 메뉴는 부모의 모션(transform) 영향을 받지 않게 형제로 둔다. */}
      {sub && subItem?.submenu && (
        <MenuSurface
          key={sub.value}
          id={subId}
          items={subItem.submenu}
          title={subItem.submenuTitle}
          density={density}
          submenuMode={submenuMode}
          anchor={() => itemRefs.current[subIndex] ?? null}
          side="right"
          align="start"
          label={typeof subItem.label === 'string' ? subItem.label : undefined}
          focusRequest={sub.request ?? NO_FOCUS}
          onCloseAll={onCloseAll}
          onBack={() => {
            setOpenSub(null);
            focusInPanel(panelRef.current, itemRefs.current[subIndex]);
          }}
          closing={closing || sub.closing}
          onExited={removeClosedSub}
        />
      )}
    </>
  );
}

/**
 * 버튼을 열어 실행할 명령을 고르는 메뉴. 경험 목록의 이동 · 삭제, 리스트 · 맵의 템플릿 추가, 상단 프로필 메뉴.
 * WAI-ARIA 메뉴 버튼: 열면 포커스가 행으로 옮겨 가고, 고르면 닫힌 뒤 트리거로 돌아온다.
 */
export function ActionMenu({
  items,
  trigger,
  title,
  density = 'compact',
  submenuMode = 'cascade',
  side = 'bottom',
  align = 'start',
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  className,
  style,
}: ActionMenuProps) {
  const baseId = useId();
  const triggerId = `${baseId}-trigger`;
  const menuId = `${baseId}-menu`;
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const isOpen = openProp ?? innerOpen;
  // 닫힘 모션 동안 메뉴를 남겨 둔다. 다시 열면 새 메뉴로 그린다.
  const [present, setPresent] = useState(isOpen);
  const [generation, setGeneration] = useState(0);
  if (isOpen && !present) setPresent(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  // 문서용으로 처음부터 열어 둔 메뉴는 포커스를 가져가지 않는다.
  const [focusRequest, setFocusRequest] = useState<{ focus: Focus }>({ focus: 'none' });

  const setOpen = (next: boolean) => {
    if (next === isOpen) return;
    if (openProp === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };

  const openWith = (focus: Focus) => {
    setFocusRequest({ focus });
    // 닫히는 중에 다시 열면 남은 하위 메뉴 · 목록 상태 없이 새로 그린다.
    if (present && !isOpen) setGeneration((current) => current + 1);
    setOpen(true);
  };

  const closeAll = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  // 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  });

  const removeRoot = useCallback(() => setPresent(false), []);
  const anchor = useCallback(() => triggerRef.current, []);

  const triggerProps: ActionMenuTriggerProps = {
    ref: (node) => {
      triggerRef.current = node;
    },
    id: triggerId,
    'aria-haspopup': 'menu',
    'aria-expanded': isOpen,
    'aria-controls': isOpen ? menuId : undefined,
    onClick: (event) => {
      if (isOpen) setOpen(false);
      // 키보드(Enter · Space)로 열면 첫 행, 마우스로 열면 패널에 포커스를 둔다.
      else openWith(event.detail === 0 ? 'first' : 'menu');
    },
    onKeyDown: (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        openWith(event.key === 'ArrowDown' ? 'first' : 'last');
      } else if (event.key === 'Escape' && isOpen) {
        event.preventDefault();
        setOpen(false);
      }
    },
  };

  return (
    <div
      ref={rootRef}
      className={cx(styles.root, className)}
      style={style}
      onBlur={(event) => {
        const next = event.relatedTarget;
        // 실제로 메뉴 밖의 요소로 이동했을 때 닫는다. 목록 교체와 창 전환은 포커스 대상이 없다.
        if (isOpen && next && next !== document.body && !event.currentTarget.contains(next)) {
          setOpen(false);
        }
      }}
    >
      {trigger(triggerProps)}
      {present && (
        <MenuSurface
          key={generation}
          id={menuId}
          items={items}
          title={title}
          density={density}
          submenuMode={submenuMode}
          anchor={anchor}
          side={side}
          align={align}
          label={ariaLabel}
          labelledBy={ariaLabelledby ?? (ariaLabel ? undefined : triggerId)}
          focusRequest={focusRequest}
          onCloseAll={closeAll}
          closing={!isOpen}
          onExited={removeRoot}
        />
      )}
    </div>
  );
}
