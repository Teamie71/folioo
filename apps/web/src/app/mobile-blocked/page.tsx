'use client';

import { text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { useGoBack } from '@/hooks/useGoBack';

export default function MobileBlockedPage() {
  const goBack = useGoBack();

  return (
    <div className='flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center px-[1rem] pb-[10.5rem]'>
      <div className='flex flex-col items-center gap-[2.5rem] text-center'>
        <p className={text.body.body2.regular}>
          모바일 환경을 지원하지 않는 페이지예요.
          <br />
          PC로 접속하여 진행해주세요.
        </p>
        <ActionButton onClick={goBack}>이전 페이지로</ActionButton>
      </div>
    </div>
  );
}
