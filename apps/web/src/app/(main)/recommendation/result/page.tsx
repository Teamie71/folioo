'use client';

import { Button } from '@/components/ui/button';
import { RecommendationResult } from '@/features/recommendation/desktop/RecommendationResult';
import { RecommendationResultMobile } from '@/features/recommendation/mobile/RecommendationResultMobile';
import { useState } from 'react';

export default function ResultPage() {
  const [isMobile, setIsMobile] = useState(false);

  return (
    <>
      {isMobile ? <RecommendationResultMobile /> : <RecommendationResult />}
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
    </>
  );
}
