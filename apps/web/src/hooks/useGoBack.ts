'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';

/** TypeScript에 아직 없는 Navigation API 타입 */
type WindowWithNavigation = Window & { navigation?: { canGoBack: boolean } };

/** 이전 화면으로 돌아간다. 공유 링크로 바로 열어 돌아갈 화면이 없으면 홈으로 보낸다. */
export function useGoBack() {
  const router = useRouter();

  return useCallback(() => {
    // history.length는 앞으로 가기 기록까지 세므로 canGoBack이 없는 브라우저에서만 쓴다.
    const { navigation } = window as WindowWithNavigation;
    const canGoBack = navigation?.canGoBack ?? window.history.length > 1;
    if (canGoBack) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router]);
}
