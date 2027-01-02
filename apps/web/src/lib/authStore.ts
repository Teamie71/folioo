export type AuthStatus = 'restoring' | 'signedIn' | 'signedOut';

// TODO(auth): 실제 인증을 연결하면 저장된 임시 상태 대신 세션 복원 결과를 사용한다.
const STORAGE_KEY = 'folioo-temporary-auth';

/**
 * 지난번에 로그인한 사용자인지 html에 표시해, 로그인 확인 중에도 화면이 밀리지 않게 한다.
 * 화면이 그려지기 전에 실행하도록 루트 레이아웃의 head에 그대로 넣는다.
 * 확인이 끝난 뒤에는 바뀌지 않으므로 status가 'restoring'일 때만 사용한다.
 */
export const LAST_AUTH_SCRIPT = `(function () {
  try {
    if (localStorage.getItem('${STORAGE_KEY}') !== 'signedIn') return;
    document.documentElement.dataset.lastAuth = 'signedIn';
  } catch (error) {}
})();`;

const listeners = new Set<() => void>();
/** 저장하지 못한 상태. 브라우저가 저장소를 막아도 이 탭에서는 바뀐 상태를 유지한다. */
let unsavedStatus: AuthStatus | null = null;
/** 사용자가 직접 로그아웃해 다른 화면으로 나가는 중인지 */
let isLeaving = false;

export function getAuthStatus(): AuthStatus {
  if (unsavedStatus) return unsavedStatus;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'signedIn' || saved === 'restoring' ? saved : 'signedOut';
  } catch {
    return 'signedOut';
  }
}

/** 저장된 상태를 읽을 수 없는 서버에서는 확인 중으로 렌더링한다. */
export function getServerAuthStatus(): AuthStatus {
  return 'restoring';
}

export function getIsLeaving() {
  return isLeaving;
}

export function setAuthStatus(
  status: AuthStatus,
  options: { isLeaving?: boolean } = {},
) {
  isLeaving = options.isLeaving ?? false;
  try {
    window.localStorage.setItem(STORAGE_KEY, status);
    unsavedStatus = null;
  } catch {
    unsavedStatus = status;
  }
  notify();
}

export function subscribeAuthStatus(listener: () => void) {
  listeners.add(listener);
  // 같은 함수는 여러 번 등록해도 한 번만 실행된다.
  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

/** 화면이 다시 그려지기 전에 캐시까지 비워지도록 모든 구독자에게 한 번에 알린다. */
function notify() {
  listeners.forEach((listener) => listener());
}

/** 다른 탭에서 바뀐 상태도 반영한다. key가 null이면 저장소 전체가 비워진 것이다. */
function handleStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  unsavedStatus = null;
  isLeaving = false;
  notify();
}
