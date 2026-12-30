'use client';

import { useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getAuthStatus,
  getServerAuthStatus,
  setAuthStatus,
  subscribeAuthStatus,
} from '@/lib/authStore';

/** 화면은 이 훅의 상태와 동작만 사용한다. 토큰은 밖으로 내보내지 않는다. */
export function useAuth() {
  const queryClient = useQueryClient();
  const status = useSyncExternalStore(
    subscribeAuthStatus,
    getAuthStatus,
    getServerAuthStatus,
  );

  return {
    status,
    signIn: () => setAuthStatus('signedIn'),
    signOut: () => {
      setAuthStatus('signedOut');
      // 이전 사용자의 데이터가 다음 화면이나 계정에 남지 않게 한다.
      queryClient.clear();
    },
  };
}
