import { useId, type ComponentPropsWithoutRef } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './LinkCard.css';

export type LinkCardSize = 'default' | 'compact';

export type LinkCardProps = Omit<
  ComponentPropsWithoutRef<'a'>,
  'children' | 'aria-label' | 'aria-labelledby' | 'dangerouslySetInnerHTML'
> & {
  href: string;
  size?: LinkCardSize;
  title: string;
  tag: string;
  date: string;
};

function Tag({ label }: { label: string }) {
  return <span className={styles.tag}>{label}</span>;
}

export function LinkCard({
  href,
  size = 'default',
  title,
  tag,
  date,
  className,
  ...props
}: LinkCardProps) {
  const titleId = useId();

  return (
    <a
      {...props}
      href={href}
      aria-labelledby={titleId}
      className={cx(styles.root, styles.size[size], className)}
    >
      <span className={styles.content}>
        <span id={titleId} className={styles.title[size]}>
          {title}
        </span>
        <Tag label={tag} />
      </span>
      <time className={styles.date[size]}>{date}</time>
    </a>
  );
}
