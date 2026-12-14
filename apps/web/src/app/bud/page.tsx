import type { Metadata } from 'next';
import { BudShowcase } from './BudShowcase';

export const metadata: Metadata = {
  title: 'BUD 컴포넌트 확인',
  description: '@bud-design/ui 컴포넌트의 조합과 상태를 확인한다.',
  // 개발 중 임시 배포로 공개한다. 검색 결과에는 노출하지 않는다.
  robots: { index: false, follow: false },
};

/**
 * 컴포넌트 확인용 페이지.
 * 개발 과정에서 팀이 배포 주소로 확인할 수 있게 production에서도 연다(임시).
 * 정식 출시 전에는 다시 개발 서버 전용으로 막는다.
 */
export default function BudPage() {
  return <BudShowcase />;
}
