'use client';

import { useState, type ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { LoginRequiredModal } from './LoginRequiredModal';

/** 로그인한 사용자만 볼 수 있는 화면을 감싼다. 비로그인이면 본문 대신 로그인 안내 모달을 보여준다. */
export function LoginRequiredGuard({ children }: { children: ReactNode }) {
  const { status, isLeaving } = useAuth();
  const [hasEntered, setHasEntered] = useState(false);
  if (status === 'signedIn' && !hasEntered) setHasEntered(true);

  if (status === 'restoring') return null;
  // 이 화면에서 로그아웃하면 홈으로 옮겨지는 동안 안내 모달이 잠깐 뜨지 않게 본문을 유지한다.
  if (status === 'signedIn' || (hasEntered && isLeaving)) return children;
  return <LoginRequiredModal open replace />;
}
