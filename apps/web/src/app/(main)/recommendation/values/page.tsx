'use client';

import { Button } from '@/components/ui/button';
import { RecommendationValuesStep } from '@/features/recommendation/desktop/RecommendationValuesStep';
import { RecommendationValuesStepMobile } from '@/features/recommendation/mobile/RecommendationValuesStepMobile';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function ValuesPage() {
  const [isMobile, setIsMobile] = useState(false);
  const router = useRouter();

  return (
    <>
      {isMobile ? (
        <RecommendationValuesStepMobile />
      ) : (
        <RecommendationValuesStep />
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
            onClick={() => router.push('/recommendation/waiting')}
          >
            /waiting 페이지 가기
          </Button>
        </div>
      )}
    </>
  );
}
