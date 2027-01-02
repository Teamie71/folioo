'use client';

import { useSyncExternalStore } from 'react';
import {
  getAuthStatus,
  getIsLeaving,
  getServerAuthStatus,
  setAuthStatus,
  subscribeAuthStatus,
} from '@/lib/authStore';

/** 화면은 이 훅의 상태와 동작만 사용한다. 토큰은 밖으로 내보내지 않는다. */
export function useAuth() {
  const status = useSyncExternalStore(
    subscribeAuthStatus,
    getAuthStatus,
    getServerAuthStatus,
  );

  return {
    status,
    isLeaving: getIsLeaving(),
    signIn: () => setAuthStatus('signedIn'),
    /** 로그아웃한 뒤 바로 다른 화면으로 옮겨야 한다. */
    signOut: () => setAuthStatus('signedOut', { isLeaving: true }),
  };
}
