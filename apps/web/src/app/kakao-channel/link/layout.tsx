import { color, text } from '@bud-design/tokens';
import type { ReactNode } from 'react';

export default function KakaoLinkLayout({ children }: { children: ReactNode }) {
  return (
    <main
      className={`${text.body.body2.regular} ${color.text.secondary} mx-auto flex min-h-dvh w-full max-w-[32.5rem] flex-col items-center justify-center gap-[1.25rem] px-[1.5rem] text-center whitespace-pre-line`}
    >
      {children}
    </main>
  );
}
