import type { ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';

export function TextFieldExampleGrid({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className='flex flex-col gap-3'>
      <h4 className={text.body.body1.semibold}>{title}</h4>
      <div className='grid min-w-0 gap-4 md:grid-cols-2'>{children}</div>
    </section>
  );
}

export function TextFieldExampleCard({
  title,
  wide,
  compact = false,
  children,
}: {
  title: string;
  wide?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col border p-4 ${compact ? 'gap-2' : 'gap-4'} ${radius.md} ${color.bg.default} ${color.border.divider} ${wide ? 'md:col-span-2' : ''}`}
    >
      <h5
        className={
          compact
            ? `${text.caption.caption1.semibold} ${color.text.default}`
            : `${text.body.body2.semibold} ${color.text.secondary}`
        }
      >
        {title}
      </h5>
      {children}
    </div>
  );
}
