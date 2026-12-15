import { CloseIcon } from '@bud-design/icons';
import type { HTMLAttributes } from 'react';
import { cx } from '../../../utils/cx';
import { IconButton } from '../../Button/IconButton/IconButton';
import { TextButton } from '../../Button/TextButton/TextButton';
import * as styles from './Snackbar.css';

export type SnackbarLayout = 'desktop' | 'mobile';

export type SnackbarAction = {
  label: string;
  /** 현재 화면에서 실행할 조작. 로그인 전에 초안을 보관하는 흐름은 화면이 관리한다. */
  onClick: () => void;
};

type SnackbarLayoutProps =
  { layout?: 'desktop'; description?: string } | { layout: 'mobile'; description?: never };

export type SnackbarProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  SnackbarLayoutProps & {
    message: string;
    action?: SnackbarAction;
    /** 닫기 조작이 필요한 경우 전달한다. 표시 여부와 하단 배치는 화면이 관리한다. */
    onDismiss?: () => void;
    closeLabel?: string;
  };

export function Snackbar({
  layout = 'desktop',
  message,
  description,
  action,
  onDismiss,
  closeLabel = '안내 닫기',
  className,
  ...rest
}: SnackbarProps) {
  return (
    <div {...rest} className={cx(styles.layout[layout], className)}>
      <div role="status" className={styles.content}>
        <p className={styles.message[layout]}>{message}</p>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {(action || onDismiss) && (
        <div className={styles.controls}>
          {action && (
            <TextButton className={styles.action[layout]} onClick={action.onClick}>
              {action.label}
            </TextButton>
          )}
          {onDismiss && (
            <IconButton
              size="s"
              icon={<CloseIcon color="default" />}
              aria-label={closeLabel}
              onClick={onDismiss}
            />
          )}
        </div>
      )}
    </div>
  );
}
