'use client';

import { useQueryClient } from '@tanstack/react-query';
import { setAuthStatus, type AuthStatus } from '@/lib/authStore';
import { useAuth } from '@/hooks/useAuth';

const OPTIONS: { status: AuthStatus; label: string }[] = [
  { status: 'signedOut', label: '비로그인' },
  { status: 'signedIn', label: '로그인' },
  { status: 'restoring', label: '확인 중' },
];

/** 개발 환경에서만 보이는 임시 로그인 상태 전환 버튼. 실제 인증을 연결하면 삭제한다. Navbar 메뉴를 가리지 않도록 높이를 20px로 둔다. */
export function TempAuthToggle() {
  const queryClient = useQueryClient();
  const { status, signIn, signOut } = useAuth();

  const select = (next: AuthStatus) => {
    if (next === 'signedIn') signIn();
    else if (next === 'signedOut') signOut();
    else {
      // 앱을 막 열었을 때처럼 불러온 데이터가 없는 상태로 만든다.
      setAuthStatus(next);
      queryClient.clear();
    }
  };

  return (
    <div
      role='group'
      aria-label='임시 로그인 상태 전환'
      className='fixed top-0 left-1/2 z-[9999] flex h-[1.25rem] -translate-x-1/2 overflow-hidden rounded-b-[0.5rem] bg-black/80 text-[0.6875rem] leading-none whitespace-nowrap text-white'
    >
      {OPTIONS.map((option) => (
        <button
          key={option.status}
          type='button'
          aria-pressed={status === option.status}
          onClick={() => select(option.status)}
          className='cursor-pointer px-[0.625rem] aria-pressed:bg-blue-600 aria-pressed:font-bold'
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
