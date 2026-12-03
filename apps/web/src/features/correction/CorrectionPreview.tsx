'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';

type CorrectionPreviewProps = {
  desktop: ReactNode;
  mobile: ReactNode;
};

export function CorrectionPreview({ desktop, mobile }: CorrectionPreviewProps) {
  const [isMobile, setIsMobile] = useState(false);

  if (process.env.NODE_ENV !== 'development') {
    return desktop;
  }

  return (
    <>
      {isMobile ? mobile : desktop}
      <Button
        variant='secondary'
        size='small'
        className='fixed right-[1rem] bottom-[1rem] z-50'
        data-404-preview-toggle='true'
        onClick={() => setIsMobile((previous) => !previous)}
      >
        {isMobile ? 'PC로 보기' : '모바일로 보기'}
      </Button>
    </>
  );
}
