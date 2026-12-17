import * as styles from './Tag.css';

export type TagProps = {
  label: string;
};

export function Tag({ label }: TagProps) {
  return <span className={styles.root}>{label}</span>;
}
