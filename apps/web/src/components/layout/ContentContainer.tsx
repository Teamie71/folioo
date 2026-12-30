import type { ReactNode } from 'react';

const MAX_WIDTH = {
  /** 746px */
  sm: 'max-w-[46.625rem]',
  /** 1056px */
  md: 'max-w-[66rem]',
  /** 1392px */
  lg: 'max-w-[87rem]',
};

/** 콘텐츠 폭을 정한다. 공간이 부족하면 줄어들고, 좌우 여백은 레이아웃이 맡는다. */
export function ContentContainer({
  size = 'md',
  className = '',
  children,
}: {
  size?: keyof typeof MAX_WIDTH;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`mx-auto w-full ${MAX_WIDTH[size]} ${className}`}>
      {children}
    </div>
  );
}
