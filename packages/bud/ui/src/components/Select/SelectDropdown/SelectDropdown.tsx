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
  /** 라벨 옆 * 표시와 폼 필수 검사. 검사에 걸리면 트리거로 포커스를 옮기고 테두리를 오류 색으로 바꾼다. */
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
  /** 강조된 옵션을 목록 안에서 보이게 할 차례. 열릴 때 · 방향키 · 글자 입력이 요청한다(마우스 강조는 안 함). */
  const [scrollPending, setScrollPending] = useState(false);
  /** 브라우저 필수 검사에 걸린 상태. 값을 고르거나 폼을 초기화하면 풀린다. */
  const [validationFailed, setValidationFailed] = useState(false);

  // 어떤 경로로 열리든(클릭 · 키보드 · defaultOpen · open) 높이를 새로 재고 선택 항목까지 스크롤한다.
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setMaxHeight(undefined);
      setScrollPending(true);
    }
  }

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);
  const typeahead = useRef({ text: '', timer: 0 });
  /** 강조를 마지막으로 바꾼 입력. 포인터로 강조한 것만 포인터가 떠날 때 지운다. */
  const highlightSource = useRef<'pointer' | 'keyboard'>('keyboard');

  const isEnabled = useCallback(
    (index: number) => index >= 0 && index < options.length && !options[index]?.disabled,
    [options],
  );
  // 옵션이 바뀌어 강조 위치가 사라지거나 비활성이 되면 강조가 없는 것으로 본다.
  const active = isOpen && isEnabled(highlighted) ? highlighted : -1;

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

  const highlightByKey = (index: number) => {
    highlightSource.current = 'keyboard';
    setHighlighted(index);
    setScrollPending(true);
  };

  const openWith = (index: number) => {
    highlightByKey(index);
    setOpen(true);
  };

  /** 값을 바꾸고 알린다. 숨은 select(자동 완성)도 이 경로를 쓴다. */
  const commit = (index: number) => {
    const option = options[index];
    if (!option || option.disabled || disabled) return;
    setValidationFailed(false);
    if (valueProp === undefined) setInnerValue(option.value);
    if (option.value !== value) onValueChange?.(option.value);
  };

  /** 목록에서 고르기. 닫히는 중이거나 비활성이면 받지 않는다. */
  const choose = (index: number) => {
    if (!isOpen || disabled) return;
    commit(index);
    setOpen(false);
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
    const current = isOpen ? active : selectedIndex;
    // 한 글자 · 같은 글자 반복은 현재 다음부터, 이어 친 단어는 현재부터 찾는다. 현재가 없으면 처음부터.
    const offset = repeated || state.text.length === 1 ? 1 : 0;
    const start = current < 0 ? 0 : current + offset;
    for (let i = 0; i < options.length; i += 1) {
      const index = (start + i) % options.length;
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
        highlightByKey(active < 0 ? firstEnabled() : step(active, 1));
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (event.altKey) choose(active);
        else highlightByKey(active < 0 ? lastEnabled() : step(active, -1));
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
        if (active >= 0) choose(active);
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

  // 강조된(없으면 선택된) 옵션이 보이게 목록 안에서만 스크롤한다(scrollIntoView는 페이지까지 움직인다).
  // 높이가 정해진 뒤에 한다.
  useLayoutEffect(() => {
    if (!isOpen || !scrollPending || maxHeight === undefined) return;
    setScrollPending(false);
    const index = active >= 0 ? active : selectedIndex;
    const list = listRef.current;
    const node = optionRefs.current[index];
    if (!list || !node) return;
    const top = node.offsetTop;
    const bottom = top + node.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [isOpen, scrollPending, maxHeight, active, selectedIndex]);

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

  // 폼을 초기화하면 비제어 값은 기본값으로 돌리고, 숨은 select도 화면 값에 다시 맞춘다.
  const resetValue = valueProp === undefined ? (defaultValue ?? null) : valueProp;
  useEffect(() => {
    const form = selectRef.current?.form;
    if (!form) return;
    let timer = 0;
    const onReset = () => {
      if (valueProp === undefined) setInnerValue(resetValue);
      setValidationFailed(false);
      // reset 이벤트는 초기화 전에 온다. 브라우저가 select를 비운 뒤 값을 되돌린다.
      timer = window.setTimeout(() => {
        if (selectRef.current) selectRef.current.value = resetValue ?? '';
      });
    };
    form.addEventListener('reset', onReset);
    return () => {
      form.removeEventListener('reset', onReset);
      window.clearTimeout(timer);
    };
  }, [valueProp, resetValue]);

  const showPlaceholder = !selected;
  const nameId = ariaLabel != null ? `${baseId}-name` : undefined;
  const fieldNameId = label != null ? labelId : (ariaLabelledBy ?? nameId);
  const isInvalid = invalid || validationFailed;
  // 전송 이름이 있거나 필수면 숨은 select를 둔다. 필수 검사는 name과 상관없이 동작한다.
  const withNativeSelect = name != null || required;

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
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          aria-invalid={isInvalid || undefined}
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
            // 닫히는 모션 동안에는 눌러도 반응하지 않는다.
            inert={!isOpen}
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
              onPointerLeave={() => {
                // 키보드로 옮긴 강조는 포인터가 떠나도 남긴다.
                if (highlightSource.current === 'pointer') setHighlighted(-1);
              }}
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
                  data-highlighted={index === active ? '' : undefined}
                  className={styles.option}
                  onPointerMove={() => {
                    if (option.disabled) return;
                    highlightSource.current = 'pointer';
                    if (highlighted !== index) setHighlighted(index);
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
      {withNativeSelect && (
        <select
          ref={selectRef}
          aria-hidden
          tabIndex={-1}
          className={styles.hiddenSelect}
          name={name}
          required={required}
          disabled={disabled}
          value={value ?? ''}
          onChange={(event) => {
            const index = options.findIndex((option) => option.value === event.target.value);
            if (index >= 0) commit(index);
          }}
          onInvalid={(event) => {
            // 숨은 select 대신 보이는 트리거에 오류를 표시하고, 첫 번째 무효 컨트롤이면 포커스를 옮긴다.
            event.preventDefault();
            setValidationFailed(true);
            const form = event.currentTarget.form;
            const firstInvalid = form
              ? Array.from(form.elements).find(
                  (element) =>
                    'validity' in element &&
                    (element as HTMLSelectElement).willValidate &&
                    !(element as HTMLSelectElement).validity.valid,
                )
              : event.currentTarget;
            // 브라우저가 처리하지 않은 다음 무효 필드로 포커스를 옮긴 뒤에 되찾는다.
            if (firstInvalid === event.currentTarget)
              window.setTimeout(() => triggerRef.current?.focus());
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
