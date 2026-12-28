import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './Card.css';

export type CardSize = 'default' | 'compact';

export type CardSurface =
  | { surface: 'outline'; size?: CardSize; title?: ReactNode; footer?: never }
  | { surface: 'elevated'; size?: 'default'; title?: never; footer?: never }
  | { surface: 'bubble'; size?: 'default'; title?: never; footer?: ReactNode }
  | { surface: 'inset'; size?: 'default'; title?: never; footer?: never };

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
  footer,
  body,
  heading,
  children,
  className,
  ...props
}: CardProps) {
  const surfaceKey = surface === 'outline' ? size : surface;

  let inner = children;
  if (inner == null) {
    if (surface === 'bubble') {
      inner = (
        <div className={styles.content.bubble}>
          <div className={styles.body.bubble}>{body}</div>
        </div>
      );
    } else if (surface === 'inset') {
      const hasHeading = heading != null;
      inner = (
        <div className={cx(styles.content.inset, hasHeading && styles.insetWithHeading)}>
          {hasHeading && <div className={styles.heading}>{heading}</div>}
          <div className={styles.body[hasHeading ? 'insetDescription' : 'compact']}>{body}</div>
        </div>
      );
    } else {
      inner = (
        <CardContent size={size} heading={heading}>
          {body}
        </CardContent>
      );
    }
  }

  return (
    <div
      {...props}
      className={cx(styles.root, surface === 'bubble' && styles.bubbleRoot, className)}
    >
      {surface === 'outline' && title != null && <div className={styles.title}>{title}</div>}
      <div className={styles.surface[surfaceKey]}>{inner}</div>
      {surface === 'bubble' && footer != null && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}
