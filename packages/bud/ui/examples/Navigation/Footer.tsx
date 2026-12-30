/**
 * Footer (BUD: @bud-design/ui)
 *
 * 랜딩과 독립 약관 페이지에서 서비스 이동, 정책 링크, 회사 정보를 제공하는 반응형 푸터이다.
 * 기본 `layout="responsive"`는 화면 너비(768px)에 따라 PC·모바일 레이아웃을 자동 전환한다.
 * 새로고침 없이 이동하려면 `linkComponent`에 `next/link` 같은 라우터 링크를 전달한다.
 *
 * @example 반응형 기본 (PC · 모바일 자동 전환)
 * <Footer
 *   serviceLinks={[
 *     { label: '직무 찾기', href: '/recommendation' },
 *     { label: '경험 정리', href: '/experience/workspace' },
 *     { label: '포트폴리오 첨삭', href: '/correction' },
 *   ]}
 *   feedbackHref="/feedback"
 *   socialHref="https://www.instagram.com/folioo_ai"
 *   companyInfoRows={[
 *     [
 *       { label: '상호명: 티미(Teamie)' },
 *       { label: '대표자: 김수빈' },
 *       { label: '개인정보관리책임자: 김수빈' },
 *     ],
 *     [
 *       {
 *         label: '사업자등록번호: 512-16-02706',
 *         href: 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=5121602706',
 *         target: '_blank',
 *         rel: 'noopener noreferrer',
 *         ariaLabel: '공정거래위원회 사업자정보공개',
 *       },
 *       { label: '전화번호: 010-5797-0358' },
 *       { label: '이메일: teamie0701@gmail.com' },
 *     ],
 *     [{ label: '주소: (23015) 인천광역시 강화군 하점면 창후로174번길 13-27, 일부' }],
 *   ]}
 *   policyLinks={[
 *     { label: '개인정보 처리방침', href: '/privacy', emphasis: true },
 *     { label: '서비스 이용약관', href: '/tos' },
 *     { label: '마케팅 정보 수신', href: '/marketing' },
 *   ]}
 *   copyright="Copyright © 2026 Teamie. All rights reserved."
 * />
 */
export { Footer } from '@bud-design/ui';
export type {
  FooterCompanyInfoItem,
  FooterLayout,
  FooterLinkItem,
  FooterPolicyLinkItem,
  FooterProps,
} from '@bud-design/ui';
