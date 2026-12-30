import type { ReactNode } from 'react';

/** 화면의 바깥 틀. 최대 1440px이고 좌우 여백 24px을 포함한다. */
export function LayoutContainer({ children }: { children: ReactNode }) {
  return (
    <div className='mx-auto w-full max-w-[90rem] px-[1.5rem]'>{children}</div>
  );
}
