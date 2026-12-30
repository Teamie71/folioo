/**
 * Navbar (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * PC 홈 상단의 전역 이동 영역이다.
 * 홈 로고와 서비스 링크(`NavigationItem` Horizontal)를 왼쪽에, 피드백과 계정 진입을 오른쪽에 배치한다.
 * 고정 헤더 위치, 배너 오프셋, 홈 콘텐츠 최대 너비는 상위 앱 셸에서 관리한다.
 *
 * Props:
 * - items                   : NavbarNavItem[]                      (필수 · 주요 서비스 링크)
 * - accountState            : 'signedOut' | 'signedIn' | 'restoring' (기본 'signedOut')
 * - showFeedback            : boolean                              (기본 true · `feedbackHref` 전달 시 표시)
 * - feedbackHref / feedbackLabel / feedbackCurrent / onFeedbackClick (우측 피드백 링크 · 사용 화면에서 경로 연결)
 * - brandHref / onBrandClick                                       (기본 '/')
 * - loginHref / onLoginClick / loginLabel                          (signedOut 전용)
 * - accountMenuItems / accountLabel / accountMenuOpen / onAccountMenuOpenChange (signedIn 전용)
 * - linkComponent           : LinkComponent                        (기본 'a' · 새로고침 없이 이동하려면 `next/link` 같은 라우터 링크 전달)
 *
 * @example PC 홈 · 비로그인
 * ```tsx
 * <Navbar
 *   items={[
 *     { label: '직무 찾기', href: '/recommendation', current: true },
 *     { label: '경험 정리', href: '/experience/workspace' },
 *     { label: '포트폴리오 첨삭', href: '/correction' },
 *   ]}
 *   feedbackHref="/feedback"
 *   accountState="signedOut"
 *   loginHref="/login"
 * />
 * ```
 *
 * @example PC 홈 · 로그인 (MY 메뉴)
 * ```tsx
 * <Navbar
 *   items={serviceItems}
 *   feedbackHref="/feedback"
 *   accountState="signedIn"
 *   accountMenuItems={[
 *     { value: 'profile', label: '프로필', onSelect: openProfileModal },
 *     { value: 'logout', label: '로그아웃', onSelect: openLogoutModal },
 *   ]}
 * />
 * ```
 *
 * @example 세션 복원 중 (투명 자리 확보)
 * ```tsx
 * <Navbar items={serviceItems} feedbackHref="/feedback" accountState="restoring" />
 * ```
 */
export { Navbar } from '@bud-design/ui';
export type { NavbarAccountState, NavbarNavItem, NavbarProps } from '@bud-design/ui';
