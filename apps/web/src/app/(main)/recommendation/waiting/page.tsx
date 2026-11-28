'use client';
import { Button } from '@/components/ui/button';
import { RecommendationWaiting } from '@/features/recommendation/desktop/RecommendationWaiting';
import { RecommendationWaitingMobile } from '@/features/recommendation/mobile/RecommendationWaitingMobile';
import { useState } from 'react';

export default function WaitingPage() {
  const [isMobile, setIsMobile] = useState(false);
  return (
    <>
      {isMobile ? <RecommendationWaitingMobile /> : <RecommendationWaiting />}
      {process.env.NODE_ENV === 'development' && (
        <Button
          variant='secondary'
          size='small'
          className='fixed right-[1rem] bottom-[1rem] z-50'
          data-404-preview-toggle='true'
          onClick={() => setIsMobile((previous) => !previous)}
        >
          {isMobile ? 'PC로 보기' : '모바일로 보기'}
        </Button>
      )}
      ;
    </>
  );
}
