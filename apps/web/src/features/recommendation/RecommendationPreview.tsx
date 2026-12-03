'use client';

import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

type PreviewScreens = {
  desktop: ReactNode;
  mobile: ReactNode;
};

export type RecommendationPreviewProps = PreviewScreens & {
  nextStep?: 'major' | 'interest' | 'values' | 'waiting' | 'result';
  shared?: PreviewScreens;
};

export function RecommendationPreview(props: RecommendationPreviewProps) {
  return process.env.NODE_ENV === 'development' ? (
    <RecommendationPreviewControls {...props} />
  ) : null;
}

function RecommendationPreviewControls({
  desktop,
  mobile,
  nextStep,
  shared,
}: RecommendationPreviewProps) {
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);
  const [isShare, setIsShare] = useState(false);
  const screens = isShare && shared ? shared : { desktop, mobile };

  return (
    <>
      {isMobile ? screens.mobile : screens.desktop}
      <div className='fixed right-[1rem] bottom-[1rem] z-50 flex gap-[0.25rem]'>
        <Button
          variant='secondary'
          size='small'
          onClick={() => setIsMobile((previous) => !previous)}
        >
          {isMobile ? 'PC로 보기' : '모바일로 보기'}
        </Button>
        {nextStep && (
          <Button
            variant='secondary'
            size='small'
            onClick={() => router.push(`/recommendation/${nextStep}`)}
          >
            /{nextStep} 페이지 가기
          </Button>
        )}
        {shared && (
          <Button
            variant='secondary'
            size='small'
            onClick={() => setIsShare((previous) => !previous)}
          >
            {isShare ? 'Share 배너 끄기' : 'Share 배너 보기'}
          </Button>
        )}
      </div>
    </>
  );
}
