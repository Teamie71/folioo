import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './Card.css';

export type CardSize = 'default' | 'compact';

export type CardSurface =
  | { surface: 'outline'; size?: CardSize; title?: ReactNode }
  | { surface: 'elevated'; size?: 'default'; title?: never };

export type CardContentOptions =
  | { body: ReactNode; heading?: ReactNode; children?: never }
  | { children: ReactNode; body?: never; heading?: never };

export type CardProps = Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'children'> &
  CardSurface &
  CardContentOptions;

export type CardContentProps = {
  size?: CardSize;
  heading?: ReactNode;
  children: ReactNode;
};

export function CardContent({ size = 'default', heading, children }: CardContentProps) {
  const hasHeading = heading != null;
  const contentSize = hasHeading && size === 'default' ? 'heading' : size;

  return (
    <div className={cx(styles.content[contentSize], hasHeading && styles.withHeading)}>
      {hasHeading && <div className={styles.heading}>{heading}</div>}
      <div className={styles.body[hasHeading ? 'description' : size]}>{children}</div>
    </div>
  );
}

export function Card({
  surface = 'outline',
  size = 'default',
  title,
  body,
  heading,
  children,
  className,
  ...props
}: CardProps) {
  const elevated = surface === 'elevated';

  return (
    <div {...props} className={cx(styles.root, className)}>
      {!elevated && title != null && <div className={styles.title}>{title}</div>}
      <div className={styles.surface[elevated ? 'elevated' : size]}>
        {children ?? (
          <CardContent size={size} heading={heading}>
            {body}
          </CardContent>
        )}
      </div>
    </div>
  );
}
