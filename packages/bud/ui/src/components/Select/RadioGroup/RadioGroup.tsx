import { useId } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import * as entrance from './Interaction/ChipEntrance.css';
import { useChipEntranceOrder } from './Interaction/useChipEntranceOrder';
import * as styles from './RadioGroup.css';

/**
 * Figma Appearance.
 * - `row`: 사각 표시 + 라벨 목록(피드백 객관식)
 * - `chip`: 칩(직무 찾기 전공)
 * - `scale`: 동의 정도 원(직무 찾기 흥미)
 * - `card`: 제목 + 설명 카드(직무 찾기 가치관)
 */
export type RadioGroupAppearance = 'row' | 'chip' | 'scale' | 'card';

export type RadioGroupOption<V extends string = string> = {
  value: V;
  /**
   * 보기 이름. Row · Chip은 라벨, Card는 제목이다.
   * Scale은 화면에 보이지 않고 단계 이름(예: '매우 그렇다')으로 읽힌다.
   */
  label: ReactNode;
  /** Card 설명. 줄바꿈(\n)을 그대로 보여 준다. */
  description?: ReactNode;
  disabled?: boolean;
};

type GroupName =
  | { label: ReactNode; 'aria-label'?: undefined; 'aria-labelledby'?: undefined }
  | { label?: undefined; 'aria-label': string; 'aria-labelledby'?: undefined }
  | { label?: undefined; 'aria-label'?: undefined; 'aria-labelledby': string };

type RadioGroupBaseProps<V extends string> = {
  options: readonly RadioGroupOption<V>[];
  /** 제어 값. 지정하면 `onValueChange`로 바꾼다. 선택이 없으면 `null`. */
  value?: V | null;
  /** 비제어 초기 값. */
  defaultValue?: V;
  /** 사용자가 고른 값을 알린다. 같은 보기를 다시 눌러도 선택은 풀리지 않는다. */
  onValueChange?: (value: V) => void;
  /** 입력 이름. 폼 전송에 쓴다. 없으면 자동으로 만든다. */
  name?: string;
  /** 질문 아래 보조 문구. */
  description?: ReactNode;
  /** 오류 문구. 있으면 묶음을 오류 상태로 알린다. */
  errorMessage?: ReactNode;
  required?: boolean;
  /** 묶음 전체 비활성화. 요청 중 잠글 때도 쓴다. */
  disabled?: boolean;
  /** 바깥 fieldset. */
  className?: string;
  style?: CSSProperties;
  /** 보기 목록. Card의 화면 배치(가로 두 칸 등)를 여기서 정한다. */
  optionsClassName?: string;
  ref?: Ref<HTMLFieldSetElement>;
} & GroupName;

export type RadioGroupProps<V extends string = string> = RadioGroupBaseProps<V> &
  (
    | { appearance?: 'row'; entrance?: undefined; scaleLabels?: undefined }
    | {
        appearance: 'chip';
        /** 진입 모션: 질문 → 설명 → 보기가 무작위 순서로 나타난다(직무 찾기 전공). */
        entrance?: boolean;
        scaleLabels?: undefined;
      }
    | {
        appearance: 'scale';
        /** 양끝 의미. 앞 절반은 동의, 뒤 절반은 비동의 방향이다. */
        scaleLabels: { start: ReactNode; end: ReactNode };
        entrance?: undefined;
      }
    | { appearance: 'card'; entrance?: undefined; scaleLabels?: undefined }
  );

/** Figma Square Checkbox 체크(20 기준). Row 사각 표시는 Checkbox와 같은 모양을 쓴다. */
const squareCheckPath =
  'M16.1394 4.89832C16.2279 4.97377 16.3006 5.06583 16.3533 5.16923C16.406 5.27264 16.4377 5.38537 16.4466 5.50097C16.4555 5.61657 16.4414 5.73279 16.4052 5.84297C16.3689 5.95315 16.3111 6.05515 16.2352 6.14312L9.13865 14.379C9.05908 14.4714 8.96119 14.5463 8.85111 14.5993C8.74103 14.6522 8.62115 14.6819 8.49898 14.6865C8.37681 14.6912 8.255 14.6706 8.14119 14.6262C8.02737 14.5818 7.92402 14.5145 7.83761 14.4284L3.69794 10.3105C3.53643 10.144 3.44713 9.92104 3.44926 9.68967C3.45139 9.45831 3.54478 9.23703 3.70933 9.0735C3.87388 8.90997 4.09641 8.81727 4.329 8.81537C4.56159 8.81347 4.78563 8.90251 4.95285 9.06333L8.41598 12.5071L14.8892 4.9948C15.0424 4.81735 15.2601 4.70765 15.4945 4.68978C15.7289 4.67191 15.9609 4.74616 16.1394 4.89832Z';

/** AS-IS 흥미 척도 선택 아이콘(체크가 뚫린 원, 36 기준). */
const scaleCheckPath =
  'M15.48 21.24L11.61 17.37C11.28 17.04 10.86 16.875 10.35 16.875C9.84 16.875 9.42 17.04 9.09 17.37C8.76 17.7 8.595 18.12 8.595 18.63C8.595 19.14 8.76 19.56 9.09 19.89L14.22 25.02C14.58 25.38 15 25.56 15.48 25.56C15.96 25.56 16.38 25.38 16.74 25.02L26.91 14.85C27.24 14.52 27.405 14.1 27.405 13.59C27.405 13.08 27.24 12.66 26.91 12.33C26.58 12 26.16 11.835 25.65 11.835C25.14 11.835 24.72 12 24.39 12.33L15.48 21.24ZM18 36C15.51 36 13.17 35.5272 10.98 34.5816C8.79 33.636 6.885 32.3538 5.265 30.735C3.645 29.1162 2.3628 27.2112 1.4184 25.02C0.474002 22.8288 0.00120228 20.4888 2.27848e-06 18C-0.00119772 15.5112 0.471602 13.1712 1.4184 10.98C2.3652 8.7888 3.6474 6.8838 5.265 5.265C6.8826 3.6462 8.7876 2.364 10.98 1.4184C13.1724 0.4728 15.5124 0 18 0C20.4876 0 22.8276 0.4728 25.02 1.4184C27.2124 2.364 29.1174 3.6462 30.735 5.265C32.3526 6.8838 33.6354 8.7888 34.5834 10.98C35.5314 13.1712 36.0036 15.5112 36 18C35.9964 20.4888 35.5236 22.8288 34.5816 25.02C33.6396 27.2112 32.3574 29.1162 30.735 30.735C29.1126 32.3538 27.2076 33.6366 25.02 34.5834C22.8324 35.5302 20.4924 36.0024 18 36Z';

/** Scale 방향과 강도. 앞 절반은 동의, 뒤 절반은 비동의. 양끝으로 갈수록 강도(크기·진하기)가 크다. */
function scaleStep(index: number, count: number) {
  const half = count / 2;
  const tone = index < half ? 'agree' : 'disagree';
  const distance = index < half ? Math.ceil(half - index) : Math.floor(index - half) + 1;
  const strength = Math.min(Math.max(distance, 1), 3) as 1 | 2 | 3;
  return { tone, strength } as const;
}

/**
 * Card는 방향키로 포커스만 옮기고 클릭 · Enter · Space로 확정한다.
 * 네이티브 radio는 방향키로 옮기면 바로 선택되므로 막고 포커스만 이동한다.
 */
function handleCardKeyDown(event: KeyboardEvent<HTMLInputElement>) {
  const current = event.currentTarget;
  if (event.key === 'Enter') {
    event.preventDefault();
    if (!current.checked) current.click();
    return;
  }
  const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const radios = Array.from(
    current
      .closest('fieldset')
      ?.querySelectorAll<HTMLInputElement>(
        `input[type="radio"][name="${CSS.escape(current.name)}"]:not(:disabled)`,
      ) ?? [],
  );
  const index = radios.indexOf(current);
  const last = radios.length - 1;
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? last
        : event.key === 'ArrowRight' || event.key === 'ArrowDown'
          ? index >= last
            ? 0
            : index + 1
          : index <= 0
            ? last
            : index - 1;
  radios[next]?.focus();
}

export function RadioGroup<V extends string = string>(props: RadioGroupProps<V>) {
  const {
    appearance = 'row',
    options,
    value,
    defaultValue,
    onValueChange,
    name,
    label,
    description,
    errorMessage,
    required = false,
    disabled = false,
    className,
    style,
    optionsClassName,
    ref,
    entrance: entranceEnabled = false,
    scaleLabels,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  } = props;

  const autoName = useId();
  const descriptionId = useId();
  const errorId = useId();
  const groupName = name ?? autoName;
  const withEntrance = appearance === 'chip' && entranceEnabled;
  const entranceStyle = useChipEntranceOrder(options.length, withEntrance);

  const describedBy =
    [description != null && descriptionId, errorMessage != null && errorId]
      .filter(Boolean)
      .join(' ') || undefined;

  const renderOption = (option: RadioGroupOption<V>, index: number) => {
    const inputElement = (
      <input
        type="radio"
        className={styles.input}
        name={groupName}
        value={option.value}
        checked={value === undefined ? undefined : value === option.value}
        defaultChecked={value === undefined ? defaultValue === option.value : undefined}
        disabled={option.disabled}
        required={required}
        aria-invalid={errorMessage != null || undefined}
        onChange={(event) => {
          if (event.target.checked) onValueChange?.(option.value);
        }}
        onKeyDown={appearance === 'card' ? handleCardKeyDown : undefined}
      />
    );

    if (appearance === 'row') {
      return (
        <label key={option.value} {...pressEvents({})} className={styles.rowOption}>
          {inputElement}
          <span aria-hidden className={styles.rowIndicator}>
            <svg viewBox="0 0 20 20" className={styles.rowCheck}>
              <path d={squareCheckPath} fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
            </svg>
          </span>
          <span>{option.label}</span>
        </label>
      );
    }

    if (appearance === 'chip') {
      return (
        <label
          key={option.value}
          {...pressEvents({})}
          className={cx(styles.chipOption, withEntrance && entrance.choice)}
          style={entranceStyle(index)}
        >
          {inputElement}
          <span className={styles.chipText}>
            <span aria-hidden className={styles.chipTextSizer}>
              {option.label}
            </span>
            <span className={styles.chipTextLayer}>{option.label}</span>
          </span>
        </label>
      );
    }

    if (appearance === 'scale') {
      const step = scaleStep(index, options.length);
      return (
        <label
          key={option.value}
          {...pressEvents({})}
          className={cx(
            styles.scaleOption,
            styles.scaleTone[step.tone],
            styles.scaleStrength[step.strength],
          )}
        >
          {inputElement}
          <span aria-hidden className={styles.scaleCircle}>
            <svg viewBox="0 0 36 36" className={styles.scaleIcon}>
              <path d={scaleCheckPath} />
            </svg>
          </span>
          <span className={styles.srOnly}>{option.label}</span>
        </label>
      );
    }

    return (
      <label key={option.value} {...pressEvents({})} className={styles.cardOption}>
        {inputElement}
        <span className={styles.cardTitle}>{option.label}</span>
        {option.description != null && (
          <span className={styles.cardDescription}>{option.description}</span>
        )}
      </label>
    );
  };

  return (
    <fieldset
      ref={ref}
      className={cx(styles.root, className)}
      style={style}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={describedBy}
    >
      {label != null && (
        <legend className={cx(styles.legend, withEntrance && entrance.title)}>
          {label}
          {required && (
            <span aria-hidden className={styles.requiredMark}>
              *
            </span>
          )}
        </legend>
      )}
      {description != null && (
        <p id={descriptionId} className={cx(styles.description, withEntrance && entrance.hint)}>
          {description}
        </p>
      )}
      <div className={cx(styles.options[appearance], optionsClassName)}>
        {options.map(renderOption)}
      </div>
      {appearance === 'scale' && scaleLabels && (
        <div
          aria-hidden
          className={styles.scaleEnds}
          style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
        >
          <span>{scaleLabels.start}</span>
          <span>{scaleLabels.end}</span>
        </div>
      )}
      <p
        id={errorId}
        role="alert"
        aria-atomic="true"
        className={cx(styles.error, errorMessage == null && styles.srOnly)}
      >
        {errorMessage}
      </p>
    </fieldset>
  );
}
