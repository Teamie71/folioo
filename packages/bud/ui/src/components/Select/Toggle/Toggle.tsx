import { useId, useRef, useState } from 'react';
import type { CSSProperties, InputHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import * as styles from './Toggle.css';

type AccessibleName = { 'aria-label': string } | { 'aria-labelledby': string };

type ToggleBaseProps = {
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

export type ToggleSwitchProps = ToggleBaseProps &
  Pick<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name' | 'value' | 'aria-describedby'> &
  ({ label: ReactNode } | AccessibleName) & {
    appearance?: 'switch';
    label?: ReactNode;
    'aria-label'?: string;
    'aria-labelledby'?: string;
    description?: ReactNode;
    checked?: boolean;
    defaultChecked?: boolean;
    onCheckedChange?: (checked: boolean) => void;
  };

export type ToggleOption<Value extends string = string> = { value: Value; label: ReactNode };

type ToggleTabOption<Value extends string> = ToggleOption<Value> & { id: string; panelId: string };

export type ToggleOptionsProps<Value extends string = string> = ToggleBaseProps &
  AccessibleName & {
    'aria-label'?: string;
    'aria-labelledby'?: string;
    appearance: 'segmented' | 'pill';
    value?: NoInfer<Value>;
    defaultValue?: NoInfer<Value>;
    onValueChange?: (value: NoInfer<Value>) => void;
  } & (
    | {
        semantics?: 'radio';
        name?: string;
        options: readonly [ToggleOption<Value>, ToggleOption<Value>];
      }
    | {
        semantics: 'tabs';
        options: readonly [ToggleTabOption<Value>, ToggleTabOption<Value>];
      }
  );

export type ToggleProps<Value extends string = string> =
  ToggleSwitchProps | ToggleOptionsProps<Value>;

function ToggleSwitch({
  id,
  name,
  value,
  label,
  description,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  className,
  style,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: ToggleSwitchProps) {
  const descriptionId = useId();
  const descriptionIds = [describedBy, description != null ? descriptionId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cx(styles.switchRoot, className)}
      style={style}
      data-disabled={disabled || undefined}
    >
      <label className={styles.switchLabel} {...pressEvents({})}>
        <input
          className={styles.switchInput}
          type="checkbox"
          role="switch"
          id={id}
          name={name}
          value={value}
          checked={checked}
          defaultChecked={checked === undefined ? defaultChecked : undefined}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          aria-describedby={descriptionIds || undefined}
          onChange={(event) => onCheckedChange?.(event.currentTarget.checked)}
        />
        {label != null && <span className={styles.switchLabelText}>{label}</span>}
        <span className={styles.track} aria-hidden="true">
          <span className={styles.thumb} />
        </span>
      </label>
      {description != null && (
        <div id={descriptionId} className={styles.description}>
          {description}
        </div>
      )}
    </div>
  );
}

function ToggleOptions<Value extends string>(props: ToggleOptionsProps<Value>) {
  const { appearance, options, value, defaultValue, onValueChange, disabled, className, style } =
    props;
  const [internalValue, setInternalValue] = useState(defaultValue ?? options[0].value);
  const groupName = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const selectedIndex = (value ?? internalValue) === options[1].value ? 1 : 0;

  function select(index: number) {
    if (disabled || index === selectedIndex) return;
    const next = options[index].value;
    if (value === undefined) setInternalValue(next);
    onValueChange?.(next);
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        next = 1 - index;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
    select(next);
  }

  return (
    <div
      ref={groupRef}
      role={props.semantics === 'tabs' ? 'tablist' : 'radiogroup'}
      aria-label={props['aria-label']}
      aria-labelledby={props['aria-labelledby']}
      className={cx(styles.group, styles.appearance[appearance], className)}
      style={style}
      data-disabled={disabled || undefined}
      data-selected-index={selectedIndex}
    >
      {props.semantics === 'tabs'
        ? props.options.map(({ id, panelId, value: optionValue, label }, index) => (
            <button
              key={optionValue}
              type="button"
              role="tab"
              id={id}
              aria-controls={panelId}
              aria-selected={index === selectedIndex}
              tabIndex={index === selectedIndex ? 0 : -1}
              disabled={disabled}
              className={styles.optionAppearance[appearance]}
              data-selected={index === selectedIndex || undefined}
              onClick={() => select(index)}
              onKeyDown={(event) => navigateTabs(event, index)}
              {...pressEvents({})}
            >
              {label}
            </button>
          ))
        : options.map(({ value: optionValue, label }, index) => (
            <label
              key={optionValue}
              className={styles.optionAppearance[appearance]}
              data-selected={index === selectedIndex || undefined}
              {...pressEvents({})}
            >
              <input
                type="radio"
                className={styles.radioInput}
                name={props.name ?? groupName}
                value={optionValue}
                checked={index === selectedIndex}
                disabled={disabled}
                onChange={() => select(index)}
              />
              {label}
            </label>
          ))}
      <span className={styles.selection} aria-hidden="true" />
    </div>
  );
}

export function Toggle<Value extends string>(props: ToggleProps<Value>) {
  if ('options' in props) return <ToggleOptions {...props} />;
  return <ToggleSwitch {...props} />;
}
