import { ChevronDownIcon } from '@bud-design/icons';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import * as motion from './Interaction/PanelMotion.css';
import * as styles from './SelectDropdown.css';

export type SelectDropdownOption<V extends string = string> = {
  value: V;
  /** 옵션 이름. 트리거에도 그대로 보인다. */
  label: ReactNode;
  /** 글자를 입력해 옵션으로 이동할 때 비교할 문자열. label이 문자열이면 생략한다. */
  textValue?: string;
  disabled?: boolean;
};

type FieldName =
  | { label: ReactNode; 'aria-label'?: undefined; 'aria-labelledby'?: undefined }
  | { label?: undefined; 'aria-label': string; 'aria-labelledby'?: undefined }
  | { label?: undefined; 'aria-label'?: undefined; 'aria-labelledby': string };

export type SelectDropdownProps<V extends string = string> = {
  options: readonly SelectDropdownOption<V>[];
  /** 제어 값. 지정하면 `onValueChange`로 바꾼다. 선택이 없으면 `null`. */
  value?: V | null;
  /** 비제어 초기 값. */
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  /** 선택 전 안내문. */
  placeholder?: ReactNode;
  /** 제어 열림. 문서 · 예시에서 열린 모습을 고정할 때 쓴다. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 폼 전송 이름. 지정하면 숨은 select로 값이 함께 전송된다. */
  name?: string;
  required?: boolean;
  /** 오류 상태. 트리거 테두리만 color/text/error로 바뀐다(오류 문구는 화면에서 따로 둔다). */
  invalid?: boolean;
  disabled?: boolean;
  /** 바깥 상자. 기본 너비는 부모를 채운다. */
  className?: string;
  style?: CSSProperties;
  /** 트리거 버튼. */
  ref?: Ref<HTMLButtonElement>;
} & FieldName;

/** 패널과 화면 가장자리 사이에 남길 여백. */
const VIEWPORT_MARGIN = 8;
/** 트리거와 패널 간격(spacing-sm). 위치 계산에만 쓴다. */
const PANEL_GAP = 12;
/** 글자 입력 이동: 이 시간 안에 이어 친 글자는 한 단어로 본다. */
const TYPEAHEAD_RESET = 500;
/** 닫힘 애니메이션이 끝나지 않았을 때(탭 숨김 등) 패널을 치우는 시간. */
const EXIT_FALLBACK = 400;

type Side = 'bottom' | 'top';

const textOf = (option: SelectDropdownOption) =>
  (option.textValue ?? (typeof option.label === 'string' ? option.label : '')).toLowerCase();

const assignRef = <T,>(ref: Ref<T> | undefined, node: T | null) => {
  if (typeof ref === 'function') ref(node);
  else if (ref) (ref as { current: T | null }).current = node;
};

/**
 * 목록을 열어 값 하나를 고르는 필드. 회원 탈퇴 사유 선택.
 * WAI-ARIA select-only combobox: 포커스는 트리거에 머물고, 강조된 옵션은 aria-activedescendant로 알린다.
 */
export function SelectDropdown<V extends string = string>(props: SelectDropdownProps<V>) {
  const {
    options,
    value: valueProp,
    defaultValue,
    onValueChange,
    placeholder = '선택해 주세요.',
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    name,
    required = false,
    invalid = false,
    disabled = false,
    className,
    style,
    ref,
    label,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  } = props;

  const baseId = useId();
  const labelId = `${baseId}-label`;
  const valueId = `${baseId}-value`;
  const listId = `${baseId}-list`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  const [innerValue, setInnerValue] = useState<V | null>(defaultValue ?? null);
  const value = valueProp === undefined ? innerValue : valueProp;
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const isOpen = !disabled && (openProp ?? innerOpen);
  // 닫힘 모션이 끝날 때까지 패널을 남겨 둔다.
  const [present, setPresent] = useState(isOpen);
  if (isOpen && !present) setPresent(true);

  const [highlighted, setHighlighted] = useState(-1);
  const [side, setSide] = useState<Side>('bottom');
  const [maxHeight, setMaxHeight] = useState<number>();

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);
  const typeahead = useRef({ text: '', timer: 0 });
  /** 방향키 · 글자 입력으로 바꾼 강조만 화면 안으로 스크롤한다(마우스 강조는 그대로). */
  const scrollOnHighlight = useRef(false);

  const isEnabled = useCallback(
    (index: number) => index >= 0 && index < options.length && !options[index]?.disabled,
    [options],
  );
  const firstEnabled = () => options.findIndex((option) => !option.disabled);
  const lastEnabled = () => {
    for (let index = options.length - 1; index >= 0; index -= 1) if (isEnabled(index)) return index;
    return -1;
  };
  const step = (from: number, delta: 1 | -1) => {
    for (let index = from + delta; index >= 0 && index < options.length; index += delta) {
      if (isEnabled(index)) return index;
    }
    return from;
  };

  const setOpen = (next: boolean) => {
    if (next === isOpen) return;
    if (openProp === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };

  const openWith = (index: number) => {
    scrollOnHighlight.current = true;
    setHighlighted(index);
    // 높이를 새로 재기 전까지 스크롤하지 않도록 비운다.
    setMaxHeight(undefined);
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (valueProp === undefined) setInnerValue(option.value);
    if (option.value !== value) onValueChange?.(option.value);
    setOpen(false);
  };

  const highlightByKey = (index: number) => {
    scrollOnHighlight.current = true;
    setHighlighted(index);
  };

  /** 글자를 이어 치면 그 글자로 시작하는 옵션, 같은 글자를 반복하면 다음 옵션으로 간다. */
  const findByTypeahead = (char: string) => {
    const state = typeahead.current;
    window.clearTimeout(state.timer);
    state.text += char.toLowerCase();
    state.timer = window.setTimeout(() => {
      state.text = '';
    }, TYPEAHEAD_RESET);
    const repeated = state.text.length > 1 && [...state.text].every((c) => c === state.text[0]);
    const query = repeated ? state.text[0]! : state.text;
    const start = isOpen ? highlighted : selectedIndex;
    const offset = repeated || state.text.length === 1 ? 1 : 0;
    for (let i = 0; i < options.length; i += 1) {
      const index = (Math.max(start, 0) + offset + i) % options.length;
      if (isEnabled(index) && textOf(options[index]!).startsWith(query)) return index;
    }
    return -1;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    if (!isOpen) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
        event.preventDefault();
        openWith(
          selectedIndex >= 0 ? selectedIndex : key === 'ArrowUp' ? lastEnabled() : firstEnabled(),
        );
      } else if (key === 'Home' || key === 'End') {
        event.preventDefault();
        openWith(key === 'Home' ? firstEnabled() : lastEnabled());
      } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const index = findByTypeahead(key);
        if (index >= 0) openWith(index);
      }
      return;
    }
    switch (key) {
      case 'ArrowDown':
        event.preventDefault();
        highlightByKey(highlighted < 0 ? firstEnabled() : step(highlighted, 1));
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (event.altKey) choose(highlighted);
        else highlightByKey(highlighted < 0 ? lastEnabled() : step(highlighted, -1));
        return;
      case 'Home':
        event.preventDefault();
        highlightByKey(firstEnabled());
        return;
      case 'End':
        event.preventDefault();
        highlightByKey(lastEnabled());
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (key === ' ' && typeahead.current.text) {
          const index = findByTypeahead(key);
          if (index >= 0) highlightByKey(index);
          return;
        }
        if (isEnabled(highlighted)) choose(highlighted);
        else setOpen(false);
        return;
      case 'Escape':
        event.preventDefault();
        setOpen(false);
        return;
      case 'Tab':
        setOpen(false);
        return;
      default:
        if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
          const index = findByTypeahead(key);
          if (index >= 0) highlightByKey(index);
        }
    }
  };

  // 열 때 아래 · 위 공간을 재서 방향과 최대 높이를 정한다. 아래가 모자라고 위가 더 넓으면 위로 연다.
  const place = useCallback(() => {
    const triggerNode = triggerRef.current;
    const list = listRef.current;
    if (!triggerNode || !list) return;
    const rect = triggerNode.getBoundingClientRect();
    const viewport = window.visualViewport?.height ?? window.innerHeight;
    const below = viewport - rect.bottom - PANEL_GAP - VIEWPORT_MARGIN;
    const above = rect.top - PANEL_GAP - VIEWPORT_MARGIN;
    const content = list.scrollHeight;
    const nextSide: Side = content > below && above > below ? 'top' : 'bottom';
    setSide(nextSide);
    setMaxHeight(Math.max(nextSide === 'top' ? above : below, 0));
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [isOpen, place, options.length]);

  // 열면 선택된(없으면 강조된) 옵션이 보이게 하고, 방향키 강조는 따라 스크롤한다.
  // 목록 안에서만 스크롤한다(scrollIntoView는 페이지까지 움직인다). 높이가 정해진 뒤에 한다.
  useLayoutEffect(() => {
    if (!isOpen || maxHeight === undefined) return;
    const index = highlighted >= 0 ? highlighted : selectedIndex;
    const list = listRef.current;
    const node = optionRefs.current[index];
    if (!scrollOnHighlight.current || !list || !node) return;
    scrollOnHighlight.current = false;
    const top = node.offsetTop;
    const bottom = top + node.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [isOpen, highlighted, selectedIndex, maxHeight]);

  // 바깥을 누르면 닫는다(포커스가 옮겨 가지 않는 곳 포함).
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  });

  // 닫힘 모션이 어떤 이유로 끝나지 않아도 패널을 치운다.
  useEffect(() => {
    if (isOpen || !present) return;
    const timer = window.setTimeout(() => setPresent(false), EXIT_FALLBACK);
    return () => window.clearTimeout(timer);
  }, [isOpen, present]);

  useEffect(() => () => window.clearTimeout(typeahead.current.timer), []);

  const showPlaceholder = !selected;
  const nameId = ariaLabel != null ? `${baseId}-name` : undefined;
  const fieldNameId = label != null ? labelId : (ariaLabelledBy ?? nameId);

  return (
    <div ref={rootRef} className={cx(styles.root, className)} style={style}>
      {label != null && (
        <span id={labelId} className={styles.label}>
          {label}
          {required && (
            <span aria-hidden className={styles.requiredMark}>
              *
            </span>
          )}
        </span>
      )}
      {nameId && (
        <span id={nameId} className={styles.srOnly}>
          {ariaLabel}
        </span>
      )}
      <div className={styles.field}>
        <button
          ref={(node) => {
            triggerRef.current = node;
            assignRef(ref, node);
          }}
          type="button"
          role="combobox"
          className={styles.trigger}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={present ? listId : undefined}
          aria-labelledby={`${fieldNameId} ${valueId}`}
          aria-activedescendant={isOpen && highlighted >= 0 ? optionId(highlighted) : undefined}
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          onClick={() => {
            // Safari는 버튼을 눌러도 포커스를 주지 않아 키보드 · 바깥 닫힘이 동작하도록 직접 준다.
            triggerRef.current?.focus();
            if (isOpen) setOpen(false);
            else openWith(selectedIndex >= 0 ? selectedIndex : -1);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
        >
          <span
            id={valueId}
            className={styles.value}
            data-placeholder={showPlaceholder || undefined}
          >
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDownIcon aria-hidden className={cx(styles.arrow, motion.arrow)} />
        </button>
        {present && (
          <div
            className={cx(styles.panel, motion.panel)}
            data-side={side}
            data-state={isOpen ? 'open' : 'closed'}
            style={
              {
                '--bud-dropdown-max-height': maxHeight == null ? undefined : `${maxHeight}px`,
              } as CSSProperties
            }
            // 옵션 · 스크롤바를 눌러도 포커스가 트리거에 남게 한다.
            onMouseDown={(event) => event.preventDefault()}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && !isOpen) setPresent(false);
            }}
          >
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              tabIndex={-1}
              aria-labelledby={fieldNameId}
              className={styles.listbox}
              onPointerLeave={() => setHighlighted(-1)}
            >
              {options.map((option, index) => (
                <li
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === selectedIndex}
                  aria-disabled={option.disabled || undefined}
                  data-highlighted={index === highlighted && !option.disabled ? '' : undefined}
                  className={styles.option}
                  onPointerMove={() => {
                    if (highlighted !== index && !option.disabled) setHighlighted(index);
                  }}
                  onClick={() => choose(index)}
                >
                  {option.label}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {name != null && (
        <select
          aria-hidden
          tabIndex={-1}
          className={styles.hiddenSelect}
          name={name}
          required={required}
          disabled={disabled}
          value={value ?? ''}
          onChange={(event) => {
            const index = options.findIndex((option) => option.value === event.target.value);
            if (index >= 0) choose(index);
          }}
        >
          <option value="" />
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.textValue ?? (typeof option.label === 'string' ? option.label : option.value)}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
