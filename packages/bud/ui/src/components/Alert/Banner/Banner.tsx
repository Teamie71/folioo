import { CloseIcon } from '@bud-design/icons';
import type { CSSProperties, HTMLAttributes, MouseEvent, ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { IconButton } from '../../Button/IconButton/IconButton';
import { TextButton } from '../../Button/TextButton/TextButton';
import * as styles from './Banner.css';
import * as smoke from './Interaction/BannerSmoke.css';

export type BannerLayout = 'desktop' | 'mobile';

/**
 * 이동 액션. `href`를 주면 링크(`<a>`), 없으면 버튼으로 렌더링한다.
 * 새로고침 없이 이동하려면 `linkComponent`에 라우터 링크를 전달한다.
 */
export type BannerAction = {
  /** 이동 목적. 예: "피드백 남기기 →". 모바일은 화면에 그리지 않고 링크 이름에 붙인다. */
  label: string;
} & (
  | { href: string; onClick?: (event: MouseEvent<HTMLAnchorElement>) => void }
  | { href?: undefined; onClick: (event: MouseEvent<HTMLButtonElement>) => void }
);

export type BannerProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** @default 'desktop' */
  layout?: BannerLayout;
  /** 공지 종류. 예: "Beta" */
  tag?: string;
  /** 공지 내용. `<strong>`으로 감싼 부분은 굵게 표시한다. */
  message: ReactNode;
  /** 이동 액션. PC는 오른쪽 링크, 모바일은 Tag · 메시지 전체가 링크가 된다. */
  action?: BannerAction;
  /** 지정하면 닫기 버튼을 표시한다. 닫은 상태 저장은 화면이 관리한다. */
  onDismiss?: () => void;
  /** @default '배너 닫기' */
  closeLabel?: string;
  /** PC 내용 너비(가운데 정렬). 화면 그리드에 맞춘다. @default 1024px */
  contentWidth?: CSSProperties['maxWidth'];
  /** 액션 링크를 그릴 컴포넌트 (예: `next/link`). @default 'a' */
  linkComponent?: LinkComponent;
};

export function Banner({
  layout = 'desktop',
  tag,
  message,
  action,
  onDismiss,
  closeLabel = '배너 닫기',
  contentWidth,
  linkComponent: LinkElement = 'a',
  className,
  style,
  'aria-label': ariaLabel = '공지',
  ...rest
}: BannerProps) {
  const mobile = layout === 'mobile';

  // 뒤의 공백은 flex 배치에서 그려지지 않고, 읽을 때 Tag와 메시지를 띄운다.
  const tagNode = tag ? (
    <>
      <span className={styles.tag[layout]}>{tag}</span>{' '}
    </>
  ) : null;
  const closeNode = onDismiss ? (
    <IconButton
      size="s"
      className={styles.close}
      icon={<CloseIcon />}
      aria-label={closeLabel}
      onClick={onDismiss}
    />
  ) : null;

  const smokeNode = (
    <>
      <span aria-hidden className={smoke.yellowSmoke} />
      <span aria-hidden className={smoke.pinkSmoke} />
    </>
  );

  const rootStyle =
    contentWidth === undefined
      ? style
      : ({
          ...style,
          [styles.contentWidthVar]:
            typeof contentWidth === 'number' ? `${contentWidth}px` : contentWidth,
        } as CSSProperties);

  if (mobile) {
    const leadContent = (
      <>
        {tagNode}
        <span className={styles.message.mobile}>
          {message}
          {action && (
            <>
              <span aria-hidden className={styles.arrow}>
                {' →'}
              </span>
              <span className={styles.visuallyHidden}>{`, ${action.label}`}</span>
            </>
          )}
        </span>
      </>
    );
    const linkClass = cx(styles.lead.mobile, styles.mobileLink);

    return (
      <aside
        {...rest}
        aria-label={ariaLabel}
        className={cx(styles.layout.mobile, smoke.surface, className)}
        style={rootStyle}
      >
        {smokeNode}
        {action ? (
          action.href !== undefined ? (
            <LinkElement
              href={action.href}
              className={linkClass}
              onClick={action.onClick}
              {...pressEvents<HTMLAnchorElement>({})}
            >
              {leadContent}
            </LinkElement>
          ) : (
            <button
              type="button"
              className={linkClass}
              onClick={action.onClick}
              {...pressEvents<HTMLButtonElement>({})}
            >
              {leadContent}
            </button>
          )
        ) : (
          <p className={styles.lead.mobile}>{leadContent}</p>
        )}
        {closeNode}
      </aside>
    );
  }

  return (
    <aside
      {...rest}
      aria-label={ariaLabel}
      className={cx(styles.layout.desktop, smoke.surface, className)}
      style={rootStyle}
    >
      {smokeNode}
      <div className={styles.desktopContent}>
        <div className={styles.lead.desktop}>
          {tagNode}
          <p className={styles.message.desktop}>{message}</p>
        </div>
        {(action || closeNode) && (
          <div className={styles.controls}>
            {action &&
              (action.href !== undefined ? (
                <TextButton href={action.href} linkComponent={LinkElement} onClick={action.onClick}>
                  {action.label}
                </TextButton>
              ) : (
                <TextButton onClick={action.onClick}>{action.label}</TextButton>
              ))}
            {closeNode}
          </div>
        )}
      </div>
    </aside>
  );
}
