'use client';

import Link from 'next/link';
import { Banner, type BannerLayout } from '@/components/bud/Alert/Banner';
import { dismissFeedbackRequest } from '@/lib/feedbackRequest';

const CONTENT = {
  desktop: {
    message: (
      <>
        Beta 기간 한정! 베스트 피드백 선정 시 <strong>배민 1만원권</strong>을
        드립니다.
      </>
    ),
    actionLabel: '피드백 남기기 →',
  },
  mobile: {
    message: (
      <>
        사용 후기 남기고, <strong>배민 1만원권</strong> 받기
      </>
    ),
    actionLabel: '피드백 남기기',
  },
};

/** 상단바 아래에서 피드백을 요청한다. 닫으면 브라우저를 끌 때까지 모든 화면에서 숨긴다. */
export function FeedbackRequest({
  layout,
  className = '',
}: {
  layout: BannerLayout;
  className?: string;
}) {
  const { message, actionLabel } = CONTENT[layout];

  return (
    <Banner
      layout={layout}
      className={`[[data-feedback-request=dismissed]_&]:hidden ${className}`}
      linkComponent={Link}
      aria-label='피드백 요청'
      tag='Beta'
      message={message}
      action={{ label: actionLabel, href: '/feedback' }}
      onDismiss={dismissFeedbackRequest}
      contentWidth='66rem'
    />
  );
}
