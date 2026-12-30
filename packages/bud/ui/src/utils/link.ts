import type { AnchorHTMLAttributes, ComponentType, Ref } from 'react';

type LinkElementProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string;
  ref?: Ref<HTMLAnchorElement>;
};

/** 링크를 그릴 요소. `<a>` 속성을 그대로 받는 라우터 링크(예: `next/link`)를 넘길 수 있다. */
export type LinkComponent = 'a' | ComponentType<LinkElementProps>;
