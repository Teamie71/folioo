'use client';

import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import { useAuth } from '@/hooks/useAuth';

export function LogoutModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { signOut } = useAuth();

  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      title='정말 로그아웃 하시겠습니까?'
      confirmLabel='로그아웃'
      confirmButtonColor='default'
      onConfirm={() => {
        signOut();
        router.push('/');
      }}
    />
  );
}
