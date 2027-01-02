'use client';

import { useState } from 'react';
import { TermsAgreementFields } from '@/features/terms/TermsAgreementFields';

/** 가입 화면(/terms)에서 쓰는 약관 동의를 그대로 보여준다. */
export function SignupTermsExample() {
  const [agreement, setAgreement] = useState({
    isServiceAgreed: false,
    isPrivacyAgreed: false,
    isMarketingAgreed: false,
  });

  return (
    <TermsAgreementFields
      value={agreement}
      onChange={setAgreement}
      defaultOpen={['isServiceAgreed']}
      headingLevel={5}
    />
  );
}
