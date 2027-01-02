'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { useAuth } from '@/hooks/useAuth';

/**
 * 로그아웃 상태에서만 보인다. 로그인 여부를 확인하는 동안에는 자리만 비워 두고,
 * 지난번에 로그인한 사용자에게는 자리도 만들지 않아 아래 내용이 밀리지 않게 한다.
 */
export function LandingLoginButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { status } = useAuth();
  if (status === 'signedIn') return null;

  return (
    <div
      className={`${className} ${status === 'restoring' ? 'invisible [[data-last-auth=signedIn]_&]:hidden' : ''}`}
    >
      <ActionButton href='/login' linkComponent={Link} variant='gradient'>
        {children} <span aria-hidden='true'>→</span>
      </ActionButton>
    </div>
  );
}
