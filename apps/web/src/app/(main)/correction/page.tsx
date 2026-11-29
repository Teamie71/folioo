'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { CorrectionMainMobile } from '@/features/correction/mobile/CorrectionMainMobile';
import { CorrectionMain } from '@/features/correction/desktop/CorrectionMain';

export default function CorrectionPage() {
  const [isMobile, setIsMobile] = useState(false);

  return (
    <>
      {isMobile ? <CorrectionMainMobile /> : <CorrectionMain />}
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
