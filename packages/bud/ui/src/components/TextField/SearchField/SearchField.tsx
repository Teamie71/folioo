import { SearchIcon } from '@bud-design/icons';
import type { ComponentProps } from 'react';

import { cx } from '../../../utils/cx';
import { IconButton } from '../../Button/IconButton/IconButton';
import * as styles from './SearchField.css';

type AccessibleName =
  | { 'aria-label': string; 'aria-labelledby'?: string }
  | { 'aria-label'?: string; 'aria-labelledby': string };

export type SearchFieldProps = Omit<
  ComponentProps<'input'>,
  keyof AccessibleName | 'children' | 'className' | 'type'
> &
  AccessibleName & { className?: string };

export function SearchField({
  className,
  placeholder = '검색어를 입력하세요.',
  ...inputProps
}: SearchFieldProps) {
  return (
    <div className={cx(styles.field, className)}>
      <input {...inputProps} type="search" className={styles.input} placeholder={placeholder} />
      <IconButton
        aria-label="검색"
        className={styles.searchButton}
        disabled={inputProps.disabled}
        form={inputProps.form}
        icon={<SearchIcon focusable={false} />}
        size="hug"
        type="submit"
        onClick={({ currentTarget }) => {
          if (!currentTarget.form) currentTarget.parentElement?.querySelector('input')?.focus();
        }}
      />
    </div>
  );
}
