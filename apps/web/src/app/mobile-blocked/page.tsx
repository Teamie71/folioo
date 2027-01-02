'use client';

import { text } from '@bud-design/tokens';
import { useRouter } from 'next/navigation';
import { ActionButton } from '@/components/bud/Button/ActionButton';

/** TypeScript에 아직 없는 Navigation API 타입 */
type WindowWithNavigation = Window & { navigation?: { canGoBack: boolean } };

export default function MobileBlockedPage() {
  const router = useRouter();

  const goBack = () => {
    // 공유 링크로 바로 열면 돌아갈 화면이 없어 홈으로 보낸다.
    // history.length는 앞으로 가기 기록까지 세므로 canGoBack이 없는 브라우저에서만 쓴다.
    const { navigation } = window as WindowWithNavigation;
    const canGoBack = navigation?.canGoBack ?? window.history.length > 1;
    if (canGoBack) {
      router.back();
    } else {
      router.replace('/');
    }
  };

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
