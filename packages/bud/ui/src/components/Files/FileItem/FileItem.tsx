import { CloseIcon, PdfFileIcon } from '@bud-design/icons';
import type { ReactNode, Ref } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import * as styles from './FileItem.css';

type Removable = {
  showRemove: true;
  onRemove: () => void;
  removeButtonRef?: Ref<HTMLButtonElement>;
};

type ReadOnly = {
  showRemove?: false;
  onRemove?: never;
  removeButtonRef?: never;
};

export type FileItemProps = {
  fileName: string;
  className?: string;
} & (
  | ({ appearance?: 'Row'; fileSize?: string; icon?: ReactNode } & (Removable | ReadOnly))
  | ({ appearance: 'Tile'; fileSize?: never; icon?: never } & Removable)
);

export function FileItem({
  appearance = 'Row',
  fileName,
  fileSize,
  icon,
  showRemove,
  onRemove,
  removeButtonRef,
  className,
}: FileItemProps) {
  const isTile = appearance === 'Tile';
  const pdfIconSize = isTile ? 64 : 40;

  return (
    <div
      className={cx(
        styles.surface,
        isTile ? styles.tile : styles.row,
        !isTile && showRemove && styles.rowWithRemove,
        className,
      )}
    >
      {icon ? (
        <span className={styles.customIcon}>{icon}</span>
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
        {!isTile && fileSize && <span className={styles.fileSize}>{fileSize}</span>}
      </div>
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
