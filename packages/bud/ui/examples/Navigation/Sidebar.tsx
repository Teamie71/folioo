/**
 * Sidebar (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * PC 작업 화면의 전역 메뉴이다.
 * 펼침(`Expanded`)과 접힘(`Collapsed`, 기본값)에서 동일한 링크·순서·현재 위치를 공유한다.
 * 접힌 상태에서 상단 토글 또는 빈 영역을 클릭하면 펼쳐지고, 펼친 상태에서 접기 버튼 또는 바깥 클릭으로 접힌다.
 *
 * Props:
 * - items               : SidebarNavItem[]                    (필수 · 주 서비스 링크)
 * - secondaryItems      : SidebarNavItem[]                    (선택 · 구분선 아래 보조 링크)
 * - expanded            : boolean                             (선택 · 제어 모드 펼침 상태)
 * - defaultExpanded     : boolean                             (기본 false · 비제어 초기값)
 * - onExpandedChange    : (expanded: boolean) => void         (선택)
 * - closeOnOutsideClick : boolean                             (기본 true · 펼침 시 바깥 클릭으로 접기)
 * - expandedWidth       : string                              (기본 '15rem' · 앱 셸에서 펼친 폭 지정)
 * - accountState        : 'signedOut' | 'signedIn' | 'restoring' (기본 'signedOut')
 * - linkComponent       : LinkComponent                       (기본 'a' · 새로고침 없이 이동하려면 `next/link` 같은 라우터 링크 전달)
 *
 * @example 기본(접힘) · 로그인 상태
 * ```tsx
 * <Sidebar
 *   items={[
 *     { label: '직무 찾기', href: '/recommendation', leadingIcon: JobSearchIcon },
 *     { label: '경험 정리', href: '/experience/workspace', leadingIcon: ExperienceIcon, current: true },
 *     { label: '포트폴리오 첨삭', href: '/correction', leadingIcon: CorrectionPortfolioIcon },
 *   ]}
 *   secondaryItems={[{ label: '피드백', href: '/feedback', leadingIcon: FeedbackIcon }]}
 *   accountState="signedIn"
 *   userName="김수진"
 *   userEmail="abcfolioo@gmail.com"
 *   onProfileClick={openProfileModal}
 *   onLogoutClick={openLogoutModal}
 * />
 * ```
 *
 * @example 펼침 · 비로그인 상태
 * ```tsx
 * <Sidebar
 *   defaultExpanded
 *   items={serviceItems}
 *   secondaryItems={secondaryItems}
 *   accountState="signedOut"
 *   loginHref="/login"
 * />
 * ```
 */
export { Sidebar } from '@bud-design/ui';
export type { SidebarAccountState, SidebarNavItem, SidebarProps } from '@bud-design/ui';
