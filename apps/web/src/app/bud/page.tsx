import type { Metadata } from 'next';
import { BudShowcase } from './BudShowcase';

export const metadata: Metadata = {
  title: 'BUD 컴포넌트 확인',
  description: '@bud-design/ui 컴포넌트의 조합과 상태를 확인한다.',
};

export default function BudPage() {
  return <BudShowcase />;
}
