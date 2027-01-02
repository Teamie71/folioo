'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  Footer,
  type FooterCompanyInfoItem,
} from '@/components/bud/Navigation/Footer';

const SERVICE_LINKS = [
  { label: '직무 찾기', href: '/recommendation' },
  { label: '경험 정리', href: '/experience' },
  { label: '포트폴리오 첨삭', href: '/correction' },
];

const POLICY_LINKS = [
  { label: '개인정보 처리방침', href: '/privacy', emphasis: true },
  { label: '서비스 이용약관', href: '/tos' },
  { label: '마케팅 정보 수신', href: '/marketing' },
];

const COMPANY = { label: '상호명: 티미(Teamie)' };
const CEO = { label: '대표자: 김수빈' };
const PRIVACY_OFFICER = { label: '개인정보관리책임자: 김수빈' };
const BUSINESS_NUMBER: FooterCompanyInfoItem = {
  label: '사업자등록번호: 512-16-02706',
  href: 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=5121602706',
  target: '_blank',
  rel: 'noopener noreferrer',
  ariaLabel: '사업자등록번호 512-16-02706, 공정거래위원회 사업자정보공개',
};
const ADDRESS = {
  label: '주소: (23015) 인천광역시 강화군 하점면 창후로174번길 13-27, 일부',
};
const PHONE = { label: '전화번호: 010-5797-0358' };
const EMAIL = { label: '이메일: teamie0701@gmail.com' };

/** 화면 맨 아래에 Footer를 둔다. 내용이 짧아도 Footer는 바닥에 붙는다. 모바일은 위쪽 MobileNavbar 높이(56px)를 뺀다. */
export function FooterLayout({ children }: { children: ReactNode }) {
  return (
    <div className='flex min-h-[calc(100dvh-3.5rem)] flex-col md:min-h-dvh'>
      {children}
      <Footer
        className='mt-auto'
        linkComponent={Link}
        serviceLinks={SERVICE_LINKS}
        feedbackHref='/feedback'
        socialHref='https://www.instagram.com/folioo_ai'
        companyInfoRows={[
          [COMPANY, CEO, PRIVACY_OFFICER],
          [BUSINESS_NUMBER, PHONE, EMAIL],
          [ADDRESS],
        ]}
        mobileCompanyInfoRows={[
          [COMPANY],
          [CEO, PRIVACY_OFFICER],
          [BUSINESS_NUMBER],
          [ADDRESS],
          [PHONE],
          [EMAIL],
        ]}
        policyLinks={POLICY_LINKS}
        copyright={`Copyright © ${new Date().getFullYear()} Teamie. All rights reserved.`}
      />
    </div>
  );
}
