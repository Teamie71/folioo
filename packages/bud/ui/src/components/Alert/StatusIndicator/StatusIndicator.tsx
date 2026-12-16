import type { HTMLAttributes } from 'react';
import { cx } from '../../../utils/cx';
import { Spinner } from '../Spinner';
import { breathing } from './Interaction/StatusIndicatorMotion.css';
import * as styles from './StatusIndicator.css';

export type StatusIndicatorStatus = 'working' | 'success' | 'error';

export type StatusIndicatorProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'role' | 'aria-hidden' | 'aria-label' | 'aria-labelledby'
> & {
  status: StatusIndicatorStatus;
  /** 상태의 뜻. 화면에 보이지 않아도 스크린 리더에는 항상 전달된다. */
  label: string;
  /** 공간이 충분할 때 상태 문구를 함께 보여준다. @default false */
  showLabel?: boolean;
};

/**
 * 특정 행에 관한 상태를 작게 표시한다. 보여 줄 상태가 없으면 부모가 렌더링하지 않는다.
 *
 * 숨긴 라벨도 텍스트로 남으므로, 버튼이나 링크 행 안에 넣으면 행 이름에 상태가 이어진다
 * (예: "새로운 활동 1 작업 진행 중"). 상태가 바뀌는 순간을 따로 알리지는 않는다.
 * 행 제목과의 간격(10px)은 부모 행이 정한다.
 */
export function StatusIndicator({
  status,
  label,
  showLabel = false,
  className,
  ...rest
}: StatusIndicatorProps) {
  return (
    <span {...rest} className={cx(styles.root, className)}>
      {status === 'working' ? (
        <Spinner size="inline" tone="brand" aria-hidden />
      ) : (
        <span aria-hidden className={styles.dotBox}>
          <span className={cx(styles.dot[status], breathing)} />
        </span>
      )}
      <span className={showLabel ? styles.label[status] : styles.visuallyHidden}>{label}</span>
    </span>
  );
}
