'use client';

import { Button } from '@/components/ui/button';
import { RecommendationResult } from '@/features/recommendation/desktop/RecommendationResult';
import { RecommendationResultMobile } from '@/features/recommendation/mobile/RecommendationResultMobile';
import { useState } from 'react';

export default function ResultPage() {
  const [isMobile, setIsMobile] = useState(false);
  const [isShare, setIsShare] = useState(false);

  return (
    <>
      {isMobile ? (
        <RecommendationResultMobile isShare={isShare} />
      ) : (
        <RecommendationResult isShare={isShare} />
      )}
      {process.env.NODE_ENV === 'development' && (
        <div className='fixed right-[1rem] bottom-[1rem] z-50 flex gap-[0.25rem]'>
          <Button
            variant='secondary'
            size='small'
            data-404-preview-toggle='true'
            onClick={() => setIsMobile((previous) => !previous)}
          >
            {isMobile ? 'PC로 보기' : '모바일로 보기'}
          </Button>
          <Button
            variant='secondary'
            size='small'
            data-404-preview-toggle='true'
            onClick={() => setIsShare((previous) => !previous)}
          >
            {isShare ? 'Share 배너 끄기' : 'Share 배너 보기'}
          </Button>
        </div>
      )}
    </>
  );
}
