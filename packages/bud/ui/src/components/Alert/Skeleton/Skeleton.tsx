import type { CSSProperties, HTMLAttributes } from 'react';
import { cx } from '../../../utils/cx';
import { shimmer } from './Interaction/SkeletonMotion.css';
import * as styles from './Skeleton.css';

export type SkeletonShape = 'text' | 'block';

/** 들어올 글자의 타이포. 줄 자리와 띠 높이를 정한다. */
export type SkeletonTextStyle = 'h5' | 'body2' | 'textfield';

/** subtle은 흰 배경 위(경험 본문), strong은 옅은 회색 배경 위(에이전트 패널)에 쓴다. */
export type SkeletonTone = 'subtle' | 'strong';

/** md 8 · lg 12 */
export type SkeletonRadius = 'md' | 'lg';

type SkeletonBaseProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'role' | 'aria-hidden' | 'aria-label' | 'aria-labelledby'
> & {
  /** @default 'subtle' */
  tone?: SkeletonTone;
  /** 생략하면 부모 너비를 채운다. 지정해도 부모보다 넓어지지 않는다. */
  width?: CSSProperties['width'];
};

type SkeletonShapeProps =
  | {
      /** @default 'text' */
      shape?: 'text';
      textStyle: SkeletonTextStyle;
      height?: never;
      radius?: never;
    }
  | {
      shape: 'block';
      height: NonNullable<CSSProperties['height']>;
      /** @default 'lg' */
      radius?: SkeletonRadius;
      textStyle?: never;
    };

export type SkeletonProps = SkeletonBaseProps & SkeletonShapeProps;

/**
 * 로딩 중 콘텐츠가 들어올 자리를 표시하는 장식 요소.
 * 스크린 리더에는 숨기므로, 로딩 상태는 묶는 화면에서 한 번만 알린다(`role="status"`).
 * 줄 · 블록 사이 간격과 배치도 각 화면이 정한다.
 */
export function Skeleton({
  shape = 'text',
  textStyle,
  height,
  radius = 'lg',
  tone = 'subtle',
  width,
  className,
  style,
  ...rest
}: SkeletonProps) {
  if (shape === 'block') {
    return (
      <span
        {...rest}
        aria-hidden
        className={cx(
          styles.block,
          styles.blockRadius[radius],
          styles.tone[tone],
          shimmer,
          className,
        )}
        style={{ width, height, ...style }}
      />
    );
  }

  const typography = textStyle ?? 'body2';

  return (
    <span
      {...rest}
      aria-hidden
      className={cx(styles.line[typography], className)}
      style={{ width, ...style }}
    >
      <span className={cx(styles.bar[typography], styles.tone[tone], shimmer)} />
    </span>
  );
}
