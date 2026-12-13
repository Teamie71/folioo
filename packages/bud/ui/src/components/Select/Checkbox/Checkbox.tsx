import { useEffect, useId, useRef } from 'react';
import type { ChangeEvent, CSSProperties, InputHTMLAttributes, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import * as styles from './Checkbox.css';

export type CheckboxShape = 'square' | 'circle';

/** `'mixed'`는 묶음의 일부만 선택된 상태다. 누르면 묶음 전체를 선택(`true`)으로 알린다. */
export type CheckboxChecked = boolean | 'mixed';

/**
 * 누를 수 있는 영역. 개발자가 화면에 맞게 고른다.
 * - `control`: 체크 표시만. 라벨 글자를 눌러도 바뀌지 않는다.
 * - `label`: 체크 표시와 라벨(지정한 내용)까지. 보조 문구와 빈 곳은 제외한다.
 * - `block`: 감싼 블록 전체.
 */
export type CheckboxSelectArea = 'control' | 'label' | 'block';

type InputAttributes = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'checked' | 'defaultChecked' | 'children' | 'className' | 'style' | 'size'
>;

type CheckboxAppearance =
  { shape?: CheckboxShape; preset?: never } | { shape?: 'circle'; preset: 'agreement' };

type CheckboxBaseProps = InputAttributes &
  CheckboxAppearance & {
    /** 제어 상태. 지정하면 `onCheckedChange`로 바꾼다. */
    checked?: CheckboxChecked;
    /** 비제어 초기 상태. */
    defaultChecked?: boolean;
    /** 사용자가 상태를 바꾸면 다음 값을 알린다. Mixed를 누르면 `true`다. */
    onCheckedChange?: (checked: boolean) => void;
    disabled?: boolean;
    /** 바깥 요소(`control`은 라벨 묶음, `block`은 블록)에 붙는다. */
    className?: string;
    style?: CSSProperties;
    /** 실제 체크박스 입력. */
    ref?: Ref<HTMLInputElement>;
  };

type ControlName =
  | { label: ReactNode }
  | { label?: undefined; 'aria-label': string }
  | { label?: undefined; 'aria-labelledby': string };

/** 보조 문구. 라벨 아래 라벨 시작선에 맞춰 놓고 입력 설명으로 연결한다. 누를 수 있는 영역은 아니다. */
type DescriptionProp = { description?: ReactNode; children?: undefined };

/** 체크 표시만 누를 수 있다. 라벨은 보이는 이름으로만 연결한다. 라벨 없이 표만 둘 때도 쓴다. */
export type CheckboxControlProps = CheckboxBaseProps & {
  selectArea: 'control';
} & DescriptionProp &
  ControlName;

/** 체크 표시와 라벨까지 누를 수 있다(기본). */
export type CheckboxLabelProps = CheckboxBaseProps & {
  selectArea?: 'label';
  label: ReactNode;
} & DescriptionProp;

export type CheckboxBlockProps = CheckboxBaseProps & {
  selectArea: 'block';
  /** 선택 영역이 될 블록. 블록 안에 다른 버튼·링크를 두지 않는다. */
  children: ReactNode;
  label?: undefined;
  description?: undefined;
} & ({ 'aria-label': string } | { 'aria-labelledby': string });

export type CheckboxProps = CheckboxControlProps | CheckboxLabelProps | CheckboxBlockProps;

/** Figma Square Checkbox 체크(20 기준). 기존 체크 에셋과 같은 모양이다. */
const squareCheckPath =
  'M16.1394 4.89832C16.2279 4.97377 16.3006 5.06583 16.3533 5.16923C16.406 5.27264 16.4377 5.38537 16.4466 5.50097C16.4555 5.61657 16.4414 5.73279 16.4052 5.84297C16.3689 5.95315 16.3111 6.05515 16.2352 6.14312L9.13865 14.379C9.05908 14.4714 8.96119 14.5463 8.85111 14.5993C8.74103 14.6522 8.62115 14.6819 8.49898 14.6865C8.37681 14.6912 8.255 14.6706 8.14119 14.6262C8.02737 14.5818 7.92402 14.5145 7.83761 14.4284L3.69794 10.3105C3.53643 10.144 3.44713 9.92104 3.44926 9.68967C3.45139 9.45831 3.54478 9.23703 3.70933 9.0735C3.87388 8.90997 4.09641 8.81727 4.329 8.81537C4.56159 8.81347 4.78563 8.90251 4.95285 9.06333L8.41598 12.5071L14.8892 4.9948C15.0424 4.81735 15.2601 4.70765 15.4945 4.68978C15.7289 4.67191 15.9609 4.74616 16.1394 4.89832Z';

function Marks({ shape, agreement }: { shape: CheckboxShape; agreement: boolean }) {
  if (shape === 'circle') {
    // icon-park check-one 원형 에셋(Figma Circle Checkbox)
    const vectorEffect = agreement ? 'non-scaling-stroke' : undefined;
    return (
      <svg viewBox="0 0 20 20" fill="none" className={styles.svg}>
        <circle
          cx="10"
          cy="10"
          r="8.333"
          strokeWidth="2"
          vectorEffect={vectorEffect}
          className={styles.circleShape}
        />
        <path
          d="M6.667 10L9.167 12.5L14.167 7.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect={vectorEffect}
          className={styles.circleCheck}
        />
        <path
          d="M6.667 10H13.333"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          vectorEffect={vectorEffect}
          className={styles.dash}
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" className={styles.svg}>
      <path
        d={squareCheckPath}
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
        className={styles.squareCheck}
      />
      <path
        d="M5.5 10H14.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className={styles.dash}
      />
    </svg>
  );
}

export function Checkbox(props: CheckboxProps) {
  const {
    preset,
    shape = preset === 'agreement' ? 'circle' : 'square',
    checked,
    defaultChecked,
    onCheckedChange,
    onChange,
    disabled = false,
    className,
    style,
    ref,
    selectArea = 'label',
    label,
    description,
    children,
    'aria-describedby': describedBy,
    'aria-labelledby': labelledBy,
    ...inputRest
  } = props;

  const inputRef = useRef<HTMLInputElement | null>(null);
  const descriptionId = useId();
  const labelId = useId();
  const isMixed = checked === 'mixed';
  const agreement = preset === 'agreement';
  const rowClass = cx(styles.row, agreement && styles.agreementRow);
  const controlClass = cx(styles.control, agreement && styles.agreementControl);
  const indicatorClass = cx(
    styles.indicator,
    styles.shape[shape],
    agreement && styles.agreementIndicator,
  );

  // indeterminate는 속성으로만 바꿀 수 있다. 사용자가 누르면 브라우저가 풀기 때문에 매 렌더에 맞춘다.
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = isMixed;
  });

  const setRef = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    if (typeof ref === 'function') return ref(node);
    if (ref) ref.current = node;
  };

  const join = (...ids: (string | undefined)[]) => ids.filter(Boolean).join(' ') || undefined;
  const hasDescription = selectArea !== 'block' && description != null;
  const hasLabel = selectArea !== 'block' && label != null;
  const ariaDescribedBy = join(describedBy, hasDescription ? descriptionId : undefined);
  // control은 라벨이 <label> 밖에 있어서 aria-labelledby로 이름을 잇는다.
  const ariaLabelledBy = join(
    labelledBy,
    selectArea === 'control' && hasLabel ? labelId : undefined,
  );

  const input = (
    <input
      {...inputRest}
      ref={setRef}
      type="checkbox"
      className={cx(styles.input, selectArea !== 'block' && styles.controlInput)}
      checked={checked === undefined ? undefined : checked === true}
      defaultChecked={checked === undefined ? defaultChecked : undefined}
      disabled={disabled}
      aria-describedby={ariaDescribedBy}
      aria-labelledby={ariaLabelledBy}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const nextChecked = event.currentTarget.checked;
        // 부모가 변경을 거절하면 mixed 상태를 복원한 채로 유지한다.
        // 동기 승인 시 새 렌더의 effect가 최종 상태를 정하도록 콜백 전에 복원한다.
        if (checked !== undefined) event.currentTarget.indeterminate = isMixed;
        onChange?.(event);
        onCheckedChange?.(nextChecked);
      }}
    />
  );

  if (selectArea === 'block') {
    return (
      <label
        {...pressEvents({})}
        className={cx(styles.block, styles.hitArea, className)}
        style={style}
        data-disabled={disabled || undefined}
      >
        {input}
        {children}
        <span aria-hidden className={cx(indicatorClass, styles.blockIndicator)}>
          <Marks shape={shape} agreement={agreement} />
        </span>
      </label>
    );
  }

  const indicator = (
    <span aria-hidden className={indicatorClass}>
      <Marks shape={shape} agreement={agreement} />
    </span>
  );
  const labelText = hasLabel && (
    <span id={labelId} className={styles.labelText}>
      {label}
    </span>
  );

  return (
    <div className={cx(styles.root, className)} style={style} data-disabled={disabled || undefined}>
      {selectArea === 'control' ? (
        // 체크 표시만 <label>로 감싼다. 라벨 글자는 눌러도 바뀌지 않는다.
        <div className={rowClass}>
          <label {...pressEvents({})} className={cx(controlClass, styles.hitArea)}>
            {input}
            {indicator}
          </label>
          {labelText}
        </div>
      ) : (
        <label {...pressEvents({})} className={cx(rowClass, styles.hitArea)}>
          <span className={controlClass}>
            {input}
            {indicator}
          </span>
          {labelText}
        </label>
      )}
      {hasDescription && (
        <p
          id={descriptionId}
          className={cx(styles.descriptionText, agreement && styles.agreementDescription)}
        >
          {description}
        </p>
      )}
    </div>
  );
}
