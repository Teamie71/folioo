'use client';

import { type MouseEvent, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  Footer,
  type FooterCompanyInfoItem,
  type FooterLinkItem,
  type FooterPolicyLinkItem,
} from '@/components/bud/Navigation/Footer';

const COMPANY_INFO_DESKTOP: readonly (readonly FooterCompanyInfoItem[])[] = [
  [
    { label: '상호명: 티미(Teamie)' },
    { label: '대표자: 김수빈' },
    { label: '개인정보관리책임자: 김수빈' },
  ],
  [
    {
      label: '사업자등록번호: 512-16-02706',
      href: 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=5121602706',
      target: '_blank',
      rel: 'noopener noreferrer',
      ariaLabel: '공정거래위원회 사업자정보공개',
    },
    { label: '전화번호: 010-5797-0358' },
    { label: '이메일: teamie0701@gmail.com' },
  ],
  [
    {
      label: '주소: (23015) 인천광역시 강화군 하점면 창후로174번길 13-27, 일부',
    },
  ],
];

const COMPANY_INFO_MOBILE: readonly (readonly FooterCompanyInfoItem[])[] = [
  [{ label: '상호명: 티미(Teamie)' }],
  [{ label: '대표자: 김수빈' }, { label: '개인정보관리책임자: 김수빈' }],
  [
    {
      label: '사업자등록번호: 512-16-02706',
      href: 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=5121602706',
      target: '_blank',
      rel: 'noopener noreferrer',
      ariaLabel: '공정거래위원회 사업자정보공개',
    },
  ],
  [
    {
      label: '주소: (23015) 인천광역시 강화군 하점면 창후로174번길 13-27, 일부',
    },
  ],
  [{ label: '전화번호: 010-5797-0358' }],
  [{ label: '이메일: teamie0701@gmail.com' }],
];

const COPYRIGHT_TEXT = 'Copyright © 2026 Teamie. All rights reserved.';

export function FooterExamples() {
  const [showFeedback, setShowFeedback] = useState(true);
  const [showSocialLink, setShowSocialLink] = useState(true);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const handleNav =
    (label: string, href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      setLastAction(`이동: ${label} (${href})`);
    };

  const serviceLinks: FooterLinkItem[] = [
    {
      label: '직무 찾기',
      href: '/recommendation',
      onClick: handleNav('직무 찾기', '/recommendation'),
    },
    {
      label: '경험 정리',
      href: '/experience/workspace',
      onClick: handleNav('경험 정리', '/experience/workspace'),
    },
    {
      label: '포트폴리오 첨삭',
      href: '/correction',
      onClick: handleNav('포트폴리오 첨삭', '/correction'),
    },
  ];

  const policyLinks: FooterPolicyLinkItem[] = [
    {
      label: '개인정보 처리방침',
      href: '/privacy',
      emphasis: true,
      onClick: handleNav('개인정보 처리방침', '/privacy'),
    },
    {
      label: '서비스 이용약관',
      href: '/tos',
      onClick: handleNav('서비스 이용약관', '/tos'),
    },
    {
      label: '마케팅 정보 수신',
      href: '/marketing',
      onClick: handleNav('마케팅 정보 수신', '/marketing'),
    },
  ];

  const sharedProps = {
    serviceLinks,
    showFeedback,
    feedbackHref: '/feedback',
    showSocialLink,
    socialHref: 'https://www.instagram.com/folioo_ai',
    companyInfoRows: COMPANY_INFO_DESKTOP,
    mobileCompanyInfoRows: COMPANY_INFO_MOBILE,
    policyLinks,
    copyright: COPYRIGHT_TEXT,
    onBrandClick: handleNav('Folioo 홈', '/'),
    onFeedbackClick: handleNav('서비스 피드백 남기기', '/feedback'),
    onSocialClick: handleNav(
      'Folioo 인스타그램',
      'https://www.instagram.com/folioo_ai',
    ),
  };

  return (
    <div className='flex flex-col gap-[2rem]'>
      <div className='flex flex-wrap items-center justify-between gap-[0.75rem]'>
        <p
          aria-live='polite'
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {lastAction
            ? `마지막 동작: ${lastAction}`
            : '서비스·정책·피드백·SNS 링크를 클릭해 동작을 확인할 수 있습니다.'}
        </p>

        <div className='flex flex-wrap gap-[0.5rem]'>
          <ActionButton
            size='s'
            variant={showFeedback ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setShowFeedback((prev) => !prev)}
          >
            피드백 CTA {showFeedback ? '표시' : '숨김'}
          </ActionButton>
          <ActionButton
            size='s'
            variant={showSocialLink ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setShowSocialLink((prev) => !prev)}
          >
            SNS 링크 {showSocialLink ? '표시' : '숨김'}
          </ActionButton>
        </div>
      </div>

      {/* 1. PC 랜딩 · 약관 페이지 */}
      <section
        aria-label='PC 랜딩 · 약관 페이지 푸터'
        className='flex flex-col gap-[0.75rem]'
      >
        <h4 className={text.body.body2.semibold}>
          PC 랜딩 · 약관 페이지 (Desktop)
        </h4>
        <div
          className={`overflow-hidden border ${radius.md} ${color.border.divider}`}
        >
          <Footer {...sharedProps} layout='desktop' />
        </div>
      </section>

      {/* 2. 모바일 랜딩 · 약관 페이지 */}
      <section
        aria-label='모바일 랜딩 · 약관 페이지 푸터'
        className='flex flex-col gap-[0.75rem]'
      >
        <h4 className={text.body.body2.semibold}>
          모바일 랜딩 · 약관 페이지 (Mobile · 360px)
        </h4>
        <div
          className={`w-full max-w-[22.5rem] overflow-hidden border ${radius.md} ${color.border.divider}`}
        >
          <Footer {...sharedProps} layout='mobile' />
        </div>
      </section>

      {/* 3. 반응형 기본 (768px 기준 자동 전환) */}
      <section
        aria-label='반응형 기본 푸터'
        className='flex flex-col gap-[0.75rem]'
      >
        <div className='flex flex-col gap-[0.125rem]'>
          <h4 className={text.body.body2.semibold}>
            반응형 기본 (layout=&quot;responsive&quot;)
          </h4>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            브라우저 너비 768px을 기준으로 PC와 모바일 배치가 자동 전환되며,
            중간 폭에서도 잘림 없이 줄바꿈됩니다.
          </p>
        </div>
        <div
          className={`overflow-hidden border ${radius.md} ${color.border.divider}`}
        >
          <Footer {...sharedProps} />
        </div>
      </section>
    </div>
  );
}
