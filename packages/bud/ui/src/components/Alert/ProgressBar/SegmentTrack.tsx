import { cx } from '../../../utils/cx';
import * as motion from './Interaction/ProgressMotion.css';
import * as styles from './ProgressBar.css';

export type ProgressSegmentDetail = {
  /** 문항 단위로 나눌 1-based 단계 번호 (예: 2 = 흥미, 3 = 가치관) */
  step: number;
  /** 해당 단계 내부 문항/비교별 완료 여부 (`true` = 채움, `false` = 미채움) */
  items: readonly boolean[];
  /** 진행 문구 (예: '3/12 응답', '4회 완료'). 스크린 리더 `aria-valuetext`에 항상 반영된다. */
  countText?: string;
  /** 총 문항 수가 동적으로 바뀔 때(가치관 비교 등) 화면 표기만 숨긴다. @default false */
  hideCount?: boolean;
  /** 끝이 열려 있을 때 우측 여분 트랙을 표시한다. @default false */
  hasOpenEnd?: boolean;
};

export function SubSegmentTrack({
  items,
  hasOpenEnd = false,
}: {
  items: readonly boolean[];
  hasOpenEnd?: boolean;
}) {
  return (
    <div className={styles.subSegmentTrack} aria-hidden="true">
      {items.map((filled, index) => (
        <div
          key={index}
          data-answered={filled}
          data-segment-index={index + 1}
          className={cx(styles.subSegment, hasOpenEnd && styles.subSegmentOpenEnd)}
        >
          <div
            className={cx(styles.fill, motion.segmentTransition)}
            style={{ transform: `scaleX(${filled ? 1 : 0})` }}
          />
        </div>
      ))}
      {hasOpenEnd && <div data-segment-remainder className={styles.subSegmentRemainder} />}
    </div>
  );
}
