/**
 * SocialLoginButton (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - socialType : 'kakao' | 'naver'   (필수, 로고·기본 라벨·배경이 함께 정해짐)
 * - children   : ReactNode           (선택, 생략 시 "카카오로 로그인" · "네이버로 로그인")
 * - href       : string              (지정 시 <a>, 인증 시작 주소로 바로 이동)
 * - disabled   : boolean             (기본 false)
 *
 * 라벨을 생략하면 서비스 기본 문구("카카오로 로그인" · "네이버로 로그인")를 사용하고,
 * 카카오톡 채널 이동 모달처럼 문구만 바꿀 때는 children을 전달한다.
 * 너비는 부모를 채운다. 로그인 화면이 버튼 그룹 너비를 정한다(시안 304, 좁은 화면에서는 줄어들도록 max-width로 둔다).
 * Hover에서도 브랜드 배경을 유지하고, 눌리면 0.95로 줄어든다.
 * Disabled는 ActionButton Primary 비활성 외형(color/bg/unactive · 라벨·로고 inverse)을 따른다.
 *
 * @example 로그인 화면 · 카카오톡 이동 모달
 * ```tsx
 * <div className="flex w-full max-w-[19rem] flex-col gap-[1.25rem]">
 *   <SocialLoginButton socialType="kakao" href={getKakaoLoginUrl()} />
 *   <SocialLoginButton socialType="naver" href={getNaverLoginUrl()} />
 *   <SocialLoginButton socialType="kakao">카카오톡에서 정리하기</SocialLoginButton>
 * </div>
 * ```
 */
export { SocialLoginButton } from '@bud-design/ui';
export type {
  SocialLoginButtonAsButtonProps,
  SocialLoginButtonAsLinkProps,
  SocialLoginButtonProps,
  SocialLoginButtonSocialType,
} from '@bud-design/ui';
