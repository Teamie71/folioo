import { type HTMLAttributes, type ReactNode, useId } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './Spinner.css';
import { SpinnerButtonMotion } from './Interaction/generated/SpinnerButtonMotion';
import { SpinnerInlineMotion } from './Interaction/generated/SpinnerInlineMotion';
import { SpinnerMotion } from './Interaction/generated/SpinnerMotion';

/** Inline 12 · Button 20 · Page 60 */
export type SpinnerSize = 'inline' | 'button' | 'page';

/** Brand는 밝은 배경, Inverse는 어두운·채워진 배경(버튼 Loading 등)에 쓴다. */
export type SpinnerTone = 'brand' | 'inverse';

type SpinnerBaseProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'role' | 'aria-label' | 'aria-hidden' | 'aria-labelledby'
> & {
  /** @default 'brand' */
  tone?: SpinnerTone;
};

/**
 * Figma 속성표: 단독으로 보이는 스피너는 접근 가능한 이름이 필수다.
 * 그래서 아래 셋 중 하나를 반드시 고른다.
 * - `label`: 스피너 아래 보이는 문구(Show label). 이 문구가 곧 이름이 된다.
 *   Figma에서 라벨은 Page 크기에만 있으므로 `size="page"`일 때만 쓸 수 있다.
 * - `aria-label`: 문구 없이 스크린 리더에만 알릴 이름.
 * - `aria-hidden`: 부모가 이미 상태를 알릴 때(버튼 Loading, 상태 표시 행 등) 장식으로 쓴다.
 *
 * `size`의 기본값은 `'button'`이다.
 */
type SpinnerNameProps =
  | {
      size: 'page';
      label: Exclude<ReactNode, null | undefined | boolean>;
      'aria-label'?: never;
      'aria-hidden'?: never;
    }
  | { size?: SpinnerSize; label?: never; 'aria-label': string; 'aria-hidden'?: never }
  | { size?: SpinnerSize; label?: never; 'aria-label'?: never; 'aria-hidden': true };

export type SpinnerProps = SpinnerBaseProps & SpinnerNameProps;

/** 트랙은 icon/default 토큰을 25%로 깔아 쓴다. */
const TRACK_OPACITY = '25%';

const solidColors = { color: styles.solidColor };
const gradientColors = {
  trackColor: `color-mix(in srgb, ${styles.trackColor} ${TRACK_OPACITY}, transparent)`,
  arcStartColor: styles.arcStartColor,
  arcEndColor: styles.arcEndColor,
};

/**
 * 그림은 Rive 원본(Interaction/riv/Spinner*.riv)에서 생성한 SVG·CSS다(scripts/rive/gen-spinner.mjs).
 * 런타임을 내려받지 않으므로 서버 렌더링된 첫 화면부터 돈다.
 *
 * Figma 기준으로 작은 스피너는 트랙 없는 단색이다.
 * Inline(12)과 Button(20)은 각자의 단색 아트보드를 쓰고(Button은 링이 더 얇다),
 * Page는 트랙과 그라데이션이 있는 기본 아트보드를 크기만 바꿔 쓴다.
 */
function SpinnerArt({ size, className }: { size: SpinnerSize; className: string }) {
  switch (size) {
    case 'inline':
      return <SpinnerInlineMotion colors={solidColors} className={className} />;
    case 'button':
      return <SpinnerButtonMotion colors={solidColors} className={className} />;
    default:
      return <SpinnerMotion colors={gradientColors} className={className} />;
  }
}

export function Spinner({
  size = 'button',
  tone = 'brand',
  label,
  className,
  'aria-hidden': ariaHidden,
  'aria-label': ariaLabel,
  ...rest
}: SpinnerProps) {
  const decorative = ariaHidden === true;
  const labelId = useId();
  const hasLabel = label != null;

  return (
    <span
      {...rest}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'status'}
      aria-label={ariaLabel}
      // status는 자식 텍스트로 이름이 정해지지 않으므로 보이는 라벨을 이름으로 연결한다.
      aria-labelledby={hasLabel ? labelId : undefined}
      className={cx(styles.root, styles.tone[tone], className)}
    >
      <SpinnerArt size={size} className={cx(styles.canvasBox, styles.size[size])} />
      {hasLabel && (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      )}
    </span>
  );
}
