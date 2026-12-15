import { ErrorIcon } from '@bud-design/icons';
import type { HTMLAttributes, MouseEventHandler, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import { TextButton } from '../../Button';
import * as styles from './InlineNotice.css';

export type InlineNoticeAppearance = 'callout' | 'text';
export type InlineNoticeTone = 'info' | 'error';
export type InlineNoticeSurface = 'default' | 'secondary';
export type InlineNoticeSize = 'm' | 's';

export type InlineNoticeAction =
  | {
      label: string;
      onClick: MouseEventHandler<HTMLButtonElement>;
      href?: undefined;
      disabled?: boolean;
    }
  | {
      label: string;
      href: string;
      onClick?: MouseEventHandler<HTMLAnchorElement>;
      disabled?: boolean;
    };

type InlineNoticeOwnProps = {
  /** 해당 영역의 제약이나 해결 방법을 적는 안내 문구 */
  message: ReactNode;
  /** 기본 아이콘 표시 여부. `icon`을 넘기면 해당 아이콘이 우선 표시된다. @default false */
  showIcon?: boolean;
  /** 기본 아이콘 대신 표시할 커스텀 아이콘 (16px 슬롯) */
  icon?: ReactNode;
  /** 안내와 바로 이어지는 조작 (기존 `TextButton` · 밑줄) */
  action?: InlineNoticeAction;
  ref?: Ref<HTMLDivElement>;
};

type InlineNoticeVariantProps =
  | {
      /** 영역 안내(Callout) · 기본값 */
      appearance?: 'callout';
      /** @default 'info' */
      tone?: 'info';
      /**
       * Callout 배경 면.
       * - `'default'`: 연보라 헤더(`bg/secondary`) 안쪽 흰 면 (`color/bg/default`, 시안 기본)
       * - `'secondary'`: 흰 페이지 위 연보라 면 (`color/bg/secondary`)
       * @default 'default'
       */
      surface?: InlineNoticeSurface;
      size?: never;
    }
  | {
      /** 입력·콘텐츠 근처의 짧은 오류·제약 문구(Text) */
      appearance: 'text';
      /** @default 'error' */
      tone?: 'error';
      /**
       * Text 오류 문구 크기.
       * - `'m'`: `body/body2/regular` (16px · PDF 업로드 오류, 피드백 문항 오류)
       * - `'s'`: `caption/caption1/regular` (14px · JD·기업 분석 등 폼 입력 오류)
       * @default 'm'
       */
      size?: InlineNoticeSize;
      surface?: never;
    };

type OwnKeys = keyof InlineNoticeOwnProps | 'appearance' | 'tone' | 'surface' | 'size' | 'children';

export type InlineNoticeProps = InlineNoticeOwnProps &
  InlineNoticeVariantProps &
  Omit<HTMLAttributes<HTMLDivElement>, OwnKeys>;

export function InlineNotice(props: InlineNoticeProps) {
  const {
    message,
    appearance = 'callout',
    tone: _tone,
    surface: surfaceProp,
    size: sizeProp,
    showIcon = false,
    icon,
    action,
    role: roleProp,
    className,
    ref,
    ...rest
  } = props;
  void _tone;

  const isText = appearance === 'text';
  const surface: InlineNoticeSurface = isText ? 'default' : (surfaceProp ?? 'default');
  const size: InlineNoticeSize = isText ? (sizeProp ?? 'm') : 's';

  const resolvedRole = roleProp ?? (isText ? 'alert' : 'note');
  const resolvedIcon =
    icon ??
    (showIcon ? (
      <ErrorIcon color={isText ? 'error' : 'primary'} aria-hidden="true" focusable={false} />
    ) : null);
  const actionSize = isText && size === 'm' ? 'm' : 's';

  return (
    <div
      {...rest}
      ref={ref}
      role={resolvedRole}
      className={cx(
        styles.root,
        styles.appearance[appearance],
        isText ? styles.textSize[size] : styles.calloutSurface[surface],
        className,
      )}
    >
      {resolvedIcon !== null && (
        <span aria-hidden className={cx(styles.icon, isText && styles.textIconOffset[size])}>
          {resolvedIcon}
        </span>
      )}
      <div className={cx(styles.content, !isText && styles.calloutContent)}>
        <p className={styles.message}>{message}</p>
        {action &&
          (action.href !== undefined ? (
            <TextButton
              size={actionSize}
              color="primary"
              underline
              href={action.href}
              disabled={action.disabled}
              onClick={action.onClick}
              className={styles.action}
            >
              {action.label}
            </TextButton>
          ) : (
            <TextButton
              size={actionSize}
              color="primary"
              underline
              disabled={action.disabled}
              onClick={action.onClick}
              className={styles.action}
            >
              {action.label}
            </TextButton>
          ))}
      </div>
    </div>
  );
}
