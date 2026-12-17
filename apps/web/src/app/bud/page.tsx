import type { Metadata } from 'next';
import { BudShowcase } from './BudShowcase';

export const metadata: Metadata = {
  title: 'BUD 컴포넌트 확인',
  description: '@bud-design/ui 컴포넌트의 조합과 상태를 확인한다.',
  // 개발 중 임시 배포로 공개한다. 검색 결과에는 노출하지 않는다.
  robots: { index: false, follow: false },
};

const RESTORE_SCROLL_BEFORE_PAINT_SCRIPT = `(() => {
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    if (!nav || nav.type !== 'reload') return;
    const raw = window.sessionStorage.getItem('bud-showcase-scroll-v1');
    if (!raw) return;
    const saved = JSON.parse(raw);
    const sidebar = document.querySelector('[data-bud-sidebar]');
    if (sidebar && typeof saved.sidebarScrollTop === 'number' && saved.sidebarScrollTop > 0) {
      sidebar.scrollTop = saved.sidebarScrollTop;
    }
    if (window.scrollY === 0 && typeof saved.windowScrollY === 'number' && saved.windowScrollY > 0) {
      window.scrollTo(0, saved.windowScrollY);
    }
  } catch {}
})();`;

/**
 * 컴포넌트 확인용 페이지.
 * 개발 과정에서 팀이 배포 주소로 확인할 수 있게 production에서도 연다(임시).
 * 정식 출시 전에는 다시 개발 서버 전용으로 막는다.
 */
export default function BudPage() {
  return (
    <>
      <BudShowcase />
      <script
        dangerouslySetInnerHTML={{ __html: RESTORE_SCROLL_BEFORE_PAINT_SCRIPT }}
      />
    </>
  );
}
