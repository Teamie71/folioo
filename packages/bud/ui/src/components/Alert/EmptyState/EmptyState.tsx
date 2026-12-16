import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './EmptyState.css';

/** list는 첨삭 목록처럼 화면의 주 목록, section은 경험 그룹 · 활동처럼 화면 안의 한 영역에 쓴다. */
export type EmptyStateType = 'list' | 'section';

export type EmptyStateLayout = 'desktop' | 'mobile';

type EmptyStateBaseProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** 어떤 데이터가 없는지 적는다. `\n`은 줄바꿈으로 보인다. */
  message: string;
  /** 바로 실행할 수 있는 다음 행동. ActionButton이나, 고를 것이 있으면 ActionMenu를 넣는다. */
  action?: ReactNode;
};

type EmptyStateTypeProps =
  | {
      /** @default 'list' */
      type?: 'list';
      /** list 글자 크기. PC는 h5, 모바일은 body2 semibold. @default 'desktop' */
      layout?: EmptyStateLayout;
    }
  | {
      type: 'section';
      /** section은 PC와 모바일의 글자가 같다. */
      layout?: never;
    };

export type EmptyStateProps = EmptyStateBaseProps & EmptyStateTypeProps;

const messageStyle = (type: EmptyStateType, layout: EmptyStateLayout) => {
  if (type === 'section') return styles.message.section;
  return layout === 'mobile' ? styles.message.listMobile : styles.message.listDesktop;
};

/**
 * 보여줄 데이터가 없음을 알리고 다음 행동을 보여준다.
 * 조회가 성공했는데 비어 있을 때만 쓴다. 조회 중에는 Spinner를 쓰고, 실패는 따로 안내한다.
 *
 * 검색 결과처럼 화면을 쓰는 도중에 나타나는 문구는 목록을 감싼 요소에 `aria-live="polite"`를 둔다.
 * 문구와 함께 새로 생긴 요소는 스크린 리더가 읽지 않을 수 있어 여기서는 알리지 않는다.
 */
export function EmptyState({
  type = 'list',
  layout = 'desktop',
  message,
  action,
  className,
  ...rest
}: EmptyStateProps) {
  return (
    <div {...rest} className={cx(styles.root, className)}>
      <p className={messageStyle(type, layout)}>{message}</p>
      {action}
    </div>
  );
}
