'use client';

import { color, radius, text } from '@bud-design/tokens';
import type { Dispatch, SetStateAction } from 'react';
import type { TermsAgreement } from '@/api/profile';
import { Accordion } from '@/components/bud/Select/Accordion';
import { Checkbox } from '@/components/bud/Select/Checkbox';
import { TermsDocument } from './TermsDocument';
import {
  marketingTerms,
  privacyTerms,
  serviceTerms,
  type TermsArticle,
} from './termsArticles';

type TermsName = keyof TermsAgreement;

const TERMS: {
  name: TermsName;
  title: string;
  required: boolean;
  articles: readonly TermsArticle[];
}[] = [
  {
    name: 'isServiceAgreed',
    title: '서비스 이용약관',
    required: true,
    articles: serviceTerms,
  },
  {
    name: 'isPrivacyAgreed',
    title: '개인정보 처리방침',
    required: true,
    articles: privacyTerms,
  },
  {
    name: 'isMarketingAgreed',
    title: '마케팅 정보 수신',
    required: false,
    articles: marketingTerms,
  },
];

/** 전체 동의와 약관별 동의. 약관 본문은 여러 개를 함께 펼칠 수 있다. */
export function TermsAgreementFields({
  value,
  onChange,
  defaultOpen,
  headingLevel = 2,
}: {
  value: TermsAgreement;
  onChange: Dispatch<SetStateAction<TermsAgreement>>;
  /** 처음부터 펼쳐 둘 약관 */
  defaultOpen?: TermsName[];
  headingLevel?: 2 | 5;
}) {
  return (
    <div className='@container'>
      <div className='flex flex-col gap-[1.25rem]'>
        <div
          className={`flex p-[1rem] @min-[40rem]:px-[1.25rem] ${radius.lg} ${color.bg.secondary}`}
        >
          <Checkbox
            preset='agreement'
            checked={TERMS.every(({ name }) => value[name])}
            onCheckedChange={(next) =>
              onChange({
                isServiceAgreed: next,
                isPrivacyAgreed: next,
                isMarketingAgreed: next,
              })
            }
            // Accordion의 약관 제목과 같은 검정. 대응하는 텍스트 토큰이 없다.
            label={
              <span
                className={`text-black @min-[40rem]:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) ${text.header.h5}`}
              >
                전체 동의하기
              </span>
            }
          />
        </div>
        <Accordion
          mode='multiple'
          plainLayout='terms'
          headingLevel={headingLevel}
          defaultValue={defaultOpen}
          items={TERMS.map(({ name, title, required, articles }) => ({
            value: name,
            title,
            metadata: required ? '(필수)' : '(선택)',
            renderTermsLabel: (label) => (
              <Checkbox
                preset='agreement'
                label={label}
                aria-label={`${title} 동의 (${required ? '필수' : '선택'})`}
                checked={value[name]}
                onCheckedChange={(next) =>
                  onChange((current) => ({ ...current, [name]: next }))
                }
              />
            ),
            content: (
              <TermsDocument
                title={title}
                articles={articles}
                headingLevel={headingLevel === 2 ? 3 : 6}
              />
            ),
          }))}
        />
      </div>
    </div>
  );
}
