import { CloseIcon, PdfFileRowIcon, PdfFileTileIcon } from '@bud-design/icons';
import type { Ref } from 'react';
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
  | ({ appearance?: 'Row'; fileSize?: string } & (Removable | ReadOnly))
  | ({ appearance: 'Tile'; fileSize?: never } & Removable)
);

export function FileItem({
  appearance = 'Row',
  fileName,
  fileSize,
  showRemove,
  onRemove,
  removeButtonRef,
  className,
}: FileItemProps) {
  const isTile = appearance === 'Tile';
  const PdfIcon = isTile ? PdfFileTileIcon : PdfFileRowIcon;

  return (
    <div className={cx(styles.surface, isTile ? styles.tile : styles.row, className)}>
      <PdfIcon className={styles.pdfIcon} aria-hidden="true" focusable={false} />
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
