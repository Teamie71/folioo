import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BudShowcase } from './BudShowcase';

export const metadata: Metadata = {
  title: 'BUD 컴포넌트 확인',
  description: '@bud-design/ui 컴포넌트의 조합과 상태를 확인한다.',
};

/** 개발 서버에서만 여는 확인용 페이지 */
export default function BudPage() {
  if (process.env.NODE_ENV !== 'development') notFound();

  return <BudShowcase />;
}
