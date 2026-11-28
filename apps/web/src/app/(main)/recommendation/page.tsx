'use client';

import { Button } from '@/components/ui/button';
import { RecommendationLanding } from '@/features/recommendation/desktop/RecommendationLanding';
import { RecommendationLandingMobile } from '@/features/recommendation/mobile/RecommendationLandingMobile';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function RecommendationPage() {
  const [isMobile, setIsMobile] = useState(false);
  const router = useRouter();
  return (
    <>
      {isMobile ? <RecommendationLandingMobile /> : <RecommendationLanding />}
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
            onClick={() => router.push('/recommendation/major')}
          >
            /major 페이지 가기
          </Button>
        </div>
      )}
    </>
  );
}
