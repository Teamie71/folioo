export type AuthStatus = 'restoring' | 'signedIn' | 'signedOut';

// TODO(auth): 실제 인증을 연결하면 저장된 임시 상태 대신 세션 복원 결과를 사용한다.
const STORAGE_KEY = 'folioo-temporary-auth';

const listeners = new Set<() => void>();

export function getAuthStatus(): AuthStatus {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  return saved === 'signedIn' || saved === 'restoring' ? saved : 'signedOut';
}

/** 저장된 상태를 읽을 수 없는 서버에서는 확인 중으로 렌더링한다. */
export function getServerAuthStatus(): AuthStatus {
  return 'restoring';
}

export function setAuthStatus(status: AuthStatus) {
  window.localStorage.setItem(STORAGE_KEY, status);
  listeners.forEach((listener) => listener());
}

export function subscribeAuthStatus(listener: () => void) {
  listeners.add(listener);
  // 다른 탭에서 바뀐 상태도 반영한다.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
