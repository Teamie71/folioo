'use client';

import { Button } from '@/components/ui/button';
import { RecommendationMajorStep } from '@/features/recommendation/desktop/RecommendationMajorStep';
import { RecommendationMajorStepMobile } from '@/features/recommendation/mobile/RecommendationMajorStepMobile';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function MajorPage() {
  const [isMobile, setIsMobile] = useState(false);
  const router = useRouter();

  return (
    <>
      {isMobile ? (
        <RecommendationMajorStepMobile />
      ) : (
        <RecommendationMajorStep />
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
            onClick={() => router.push('/recommendation/interest')}
          >
            /interest 페이지 가기
          </Button>
        </div>
      )}
    </>
  );
}
