/**
 * MobileNavbar (BUD: @bud-design/ui)
 *
 * 모바일 상단바와 오른쪽 햄버거 메뉴 패널을 한 조합으로 제공한다.
 * `header`로 Home · Page · Profile 상단바를 전환하고, `accountState`로 열린 패널의 계정 영역을 분기한다.
 * 새로고침 없이 이동하려면 `linkComponent`에 `next/link` 같은 라우터 링크를 전달한다.
 *
 * @example 모바일 홈 (비로그인)
 * <MobileNavbar
 *   header="home"
 *   items={mainItems}
 *   secondaryItems={secondaryItems}
 *   accountState="signedOut"
 *   loginHref="/login"
 * />
 *
 * @example 모바일 서비스 화면 (로그인 · 구분선 생략 가능)
 * <MobileNavbar
 *   header="page"
 *   pageTitle="경험 정리"
 *   showDivider={false}
 *   onBackClick={() => router.back()}
 *   items={mainItems}
 *   secondaryItems={secondaryItems}
 *   accountState="signedIn"
 *   userName="김수진"
 *   userEmail="abcfolioo@gmail.com"
 *   profileHref="/profile"
 *   onLogoutClick={() => setLogoutModalOpen(true)}
 * />
 *
 * @example 모바일 프로필 및 독립 정책 페이지 (제목 생략)
 * <MobileNavbar
 *   header="profile"
 *   pageTitle="프로필"
 *   onBackClick={() => router.back()}
 *   items={mainItems}
 *   secondaryItems={secondaryItems}
 *   accountState="restoring"
 * />
 */
export { MobileNavbar } from '@bud-design/ui';
export type {
  MobileNavbarAccountState,
  MobileNavbarHeader,
  MobileNavbarNavItem,
  MobileNavbarProps,
} from '@bud-design/ui';
