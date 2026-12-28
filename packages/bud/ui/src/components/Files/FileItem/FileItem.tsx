import { CloseIcon, PdfFileIcon } from '@bud-design/icons';
import type { ReactNode, Ref } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import { Spinner } from '../../Alert/Spinner';
import * as styles from './FileItem.css';

export type FileItemStatus = 'default' | 'uploading' | 'error';

type Removable = {
  showRemove: true;
  onRemove: () => void;
  removeButtonRef?: Ref<HTMLButtonElement>;
  action?: never;
};

type ReadOnly = {
  showRemove?: false;
  onRemove?: never;
  removeButtonRef?: never;
  /** 우측 액션 슬롯 (`status="error"`의 `ActionButton` 등). `showRemove`와 동시에 사용하지 않는다. */
  action?: ReactNode;
};

export type FileItemProps = {
  fileName: string;
  className?: string;
} & (
  | ({
      appearance?: 'Row';
      /** Row 상태. `uploading`은 좌측 스피너, `error`는 오류 테두리·문구 색을 적용한다. @default 'default' */
      status?: FileItemStatus;
      fileSize?: string;
      /** 보조 상태 문구. 지정하면 `fileSize` 대신 표시하며 `status="error"`에서는 오류 색을 적용한다. */
      statusText?: ReactNode;
      icon?: ReactNode;
    } & (Removable | ReadOnly))
  | ({
      appearance: 'Tile';
      status?: never;
      fileSize?: never;
      statusText?: never;
      icon?: never;
    } & Removable)
);

export function FileItem({
  appearance = 'Row',
  status = 'default',
  fileName,
  fileSize,
  statusText,
  icon,
  action,
  showRemove,
  onRemove,
  removeButtonRef,
  className,
}: FileItemProps) {
  const isTile = appearance === 'Tile';
  const isUploading = !isTile && status === 'uploading';
  const isError = !isTile && status === 'error';
  const pdfIconSize = isTile ? 64 : 40;
  const subtext = statusText ?? fileSize;
  const showSubtext =
    !isTile && subtext !== undefined && subtext !== null && typeof subtext !== 'boolean';
  const showAction =
    !isTile &&
    !showRemove &&
    action !== undefined &&
    action !== null &&
    typeof action !== 'boolean';

  return (
    <div
      aria-busy={isUploading || undefined}
      className={cx(
        styles.surface,
        isTile ? styles.tile : styles.row,
        isError && styles.rowError,
        !isTile && showRemove && styles.rowWithRemove,
        className,
      )}
    >
      {icon ? (
        <span className={styles.customIcon}>{icon}</span>
      ) : isUploading ? (
        <span className={styles.customIcon}>
          {statusText ? (
            <Spinner size="button" tone="brand" aria-hidden />
          ) : (
            <Spinner size="button" tone="brand" aria-label="파일 업로드 중" />
          )}
        </span>
      ) : (
        <PdfFileIcon
          className={styles.pdfIcon}
          width={pdfIconSize}
          height={pdfIconSize}
          aria-hidden="true"
          focusable={false}
        />
      )}
      <div className={isTile ? styles.tileInfo : styles.rowInfo}>
        <span
          className={cx(styles.fileName, isTile ? styles.tileName : styles.rowName)}
          title={isTile ? undefined : fileName}
        >
          {fileName}
        </span>
        {showSubtext && (
          <span className={cx(styles.fileSize, isError && styles.statusError)}>{subtext}</span>
        )}
      </div>
      {showAction && <div className={styles.action}>{action}</div>}
      {showRemove && (
        <button
          ref={removeButtonRef}
          type="button"
          aria-label={'첨부 파일 제거 (' + fileName + ')'}
          className={cx(styles.remove, isTile ? styles.removeFromTile : styles.removeFromRow)}
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            onRemove?.();
          }}
          {...pressEvents({})}
        >
          <CloseIcon
            color="inverse"
            className={isTile ? undefined : styles.rowRemoveIcon}
            aria-hidden="true"
            focusable={false}
          />
        </button>
      )}
    </div>
  );
}
