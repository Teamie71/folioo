import { useId, useState } from 'react';
import type { KeyboardEvent, MouseEventHandler, ReactElement, ReactNode, Ref } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import { IconButton } from '../../Button/IconButton/IconButton';
import * as styles from './Tabs.css';

export type TabsAppearance = 'activity' | 'category' | 'underline';
export type TabsOrientation = 'horizontal' | 'vertical';

export type TabsAction = {
  label: string;
  icon: ReactElement;
  onClick: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

export type TabsItem<Value extends string = string> = {
  /** 탭 목록 안에서 이 탭을 구분하는 고유 값이다. 순서가 바뀌어도 같은 값을 유지한다. */
  value: Value;
  label: string;
  /** Underline에서 공간이 충분할 때 라벨 아래에 표시하는 제목이다. */
  title?: string;
  panel: ReactNode;
  /** Activity와 Category의 상태 점이 뜻하는 내용을 보조 기술에 전달한다. */
  status?: string;
  /** 활동 삭제처럼 Activity 탭 선택과 별개로 실행하는 버튼이다. */
  action?: TabsAction;
};

type TabsName =
  | { 'aria-label': string; 'aria-labelledby'?: string }
  | { 'aria-label'?: string; 'aria-labelledby': string };

type TabsLayout =
  | { appearance?: 'activity'; orientation?: 'horizontal'; listAction?: TabsAction }
  | { appearance: 'category'; orientation?: 'vertical'; listAction?: never }
  | { appearance: 'underline'; orientation?: 'horizontal'; listAction?: never };

export type TabsProps<Value extends string = string> = TabsName &
  TabsLayout & {
    items: readonly TabsItem<Value>[];
    value?: NoInfer<Value>;
    defaultValue?: NoInfer<Value>;
    onValueChange?: (value: NoInfer<Value>) => void;
    className?: string;
  };

function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, orientation: TabsOrientation) {
  const button = event.currentTarget;
  const list = button.parentElement;
  if (!list) return;

  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const index = tabs.indexOf(button);
  const rtl = orientation === 'horizontal' && getComputedStyle(list).direction === 'rtl';
  const previous = orientation === 'vertical' ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
  const next = orientation === 'vertical' ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
  let nextIndex: number;
  switch (event.key) {
    case previous:
      nextIndex = (index + tabs.length - 1) % tabs.length;
      break;
    case next:
      nextIndex = (index + 1) % tabs.length;
      break;
    case 'Home':
      nextIndex = 0;
      break;
    case 'End':
      nextIndex = tabs.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  const target = tabs[nextIndex];
  target?.focus();
  target?.click();
}

function TabActionButton({ action, className }: { action: TabsAction; className: string }) {
  return (
    <IconButton
      ref={action.ref}
      aria-label={action.label}
      icon={action.icon}
      size="hug"
      onClick={action.onClick}
      disabled={action.disabled}
      className={className}
    />
  );
}

export function Tabs<Value extends string>({
  items,
  value,
  defaultValue,
  onValueChange,
  appearance = 'activity',
  orientation = appearance === 'category' ? 'vertical' : 'horizontal',
  listAction,
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
}: TabsProps<Value>) {
  const id = useId();
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [hoveredValue, setHoveredValue] = useState<Value>();
  const [focusedValue, setFocusedValue] = useState<Value>();
  const isControlled = value !== undefined;
  const selectedIndex = Math.max(
    0,
    items.findIndex((item) => item.value === (isControlled ? value : internalValue)),
  );
  const selectedValue = items[selectedIndex]?.value;

  // 내부에서 선택을 관리할 때 선택한 탭이 사라지면 남은 첫 탭을 선택하고, 목록이 비면 선택값을 비운다.
  if (!isControlled && internalValue !== selectedValue) setInternalValue(selectedValue);

  function select(next: Value) {
    // 제어 모드에서는 표시용 대체 탭을 눌러도 부모 value와 다르면 변경을 알려 동기화할 수 있게 한다.
    if (next === (isControlled ? value : selectedValue)) return;
    if (!isControlled) setInternalValue(next);
    onValueChange?.(next);
  }

  const isActivity = appearance === 'activity';
  const isCategory = appearance === 'category';
  const isUnderline = appearance === 'underline';
  const hasTitles = isUnderline && items.some((item) => item.title != null);
  const tabId = (itemValue: Value) => `${id}-tab-${encodeURIComponent(itemValue)}`;
  const panelId = (itemValue: Value) => `${id}-panel-${encodeURIComponent(itemValue)}`;
  const statusIdOf = (itemValue: Value) => `${id}-status-${encodeURIComponent(itemValue)}`;
  const labelIdOf = (itemValue: Value) => `${id}-label-${encodeURIComponent(itemValue)}`;

  const list = items.length > 0 && (
    <div
      role="tablist"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-orientation={orientation}
      className={styles.list[appearance]}
      data-has-titles={hasTitles || undefined}
    >
      {items.map((item) => {
        const selected = selectedValue === item.value;
        const statusId = !isUnderline && item.status ? statusIdOf(item.value) : undefined;
        const labelId = statusId ? labelIdOf(item.value) : undefined;

        return (
          <button
            key={item.value}
            id={tabId(item.value)}
            type="button"
            role="tab"
            aria-labelledby={labelId}
            aria-selected={selected}
            aria-controls={panelId(item.value)}
            aria-describedby={statusId}
            tabIndex={selected ? 0 : -1}
            className={cx(styles.tab, styles.appearance[appearance])}
            onClick={() => select(item.value)}
            onKeyDown={(event) => navigateTabs(event, orientation)}
            {...(isCategory ? pressEvents<HTMLButtonElement>({}) : undefined)}
            onPointerEnter={
              item.action && isActivity ? () => setHoveredValue(item.value) : undefined
            }
            onPointerLeave={
              item.action && isActivity ? () => setHoveredValue(undefined) : undefined
            }
            onFocus={item.action && isActivity ? () => setFocusedValue(item.value) : undefined}
            onBlur={item.action && isActivity ? () => setFocusedValue(undefined) : undefined}
          >
            <span className={styles.label}>
              <span id={labelId}>{item.label}</span>
              {statusId && <span className={styles.dot} aria-hidden="true" />}
            </span>
            {hasTitles && <span className={styles.title}>{item.title}</span>}
            {statusId && (
              <span id={statusId} className={styles.srOnly}>
                {item.status}
              </span>
            )}
          </button>
        );
      })}
      {isUnderline && (
        <span
          aria-hidden="true"
          className={styles.underlineIndicator}
          style={{
            insetInlineStart: `${(selectedIndex / items.length) * 100}%`,
            width: `${100 / items.length}%`,
          }}
        />
      )}
    </div>
  );

  return (
    <div className={cx(styles.root[appearance], className)}>
      {isActivity ? (
        <div className={styles.activityHeader}>
          {list && (
            <div
              className={styles.activityGrid}
              style={{ gridTemplateColumns: `repeat(${items.length}, max-content)` }}
            >
              {list}
              {/* 버튼은 대응하는 탭과 같은 열에 배치하고, 탭 목록에는 탭만 포함한다. */}
              {items.map(({ value: itemValue, action }, index) =>
                action ? (
                  <div
                    key={itemValue}
                    style={{ gridColumn: index + 1 }}
                    className={styles.itemAction}
                    data-selected={selectedValue === itemValue || undefined}
                    data-reveal={
                      hoveredValue === itemValue || focusedValue === itemValue || undefined
                    }
                  >
                    <TabActionButton action={action} className={styles.removeButton} />
                  </div>
                ) : null,
              )}
            </div>
          )}
          {listAction && <TabActionButton action={listAction} className={styles.addButton} />}
        </div>
      ) : (
        list
      )}
      {items.map((item) => (
        <div
          key={item.value}
          id={panelId(item.value)}
          role="tabpanel"
          aria-labelledby={tabId(item.value)}
          hidden={selectedValue !== item.value}
          tabIndex={0}
          className={styles.panel}
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}
