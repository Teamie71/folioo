'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import { Modal } from '@/components/bud/Modal/Modal';
import { useAuth } from '@/hooks/useAuth';
import { useWithdraw } from '@/hooks/useProfile';

/** 탈퇴할지 물어보고, 확인하면 탈퇴한 뒤 완료 안내를 2초 동안 보여 주고 홈으로 보낸다. */
export function WithdrawFlow({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { signOut } = useAuth();
  const { mutateAsync: withdraw, isError, reset } = useWithdraw();
  const [isCompleted, setIsCompleted] = useState(false);

  return (
    <>
      <ConfirmModal
        open={open}
        onOpenChange={(nextOpen) => {
          onOpenChange(nextOpen);
          reset();
        }}
        title='정말 탈퇴하시겠습니까?'
        confirmLabel='탈퇴'
        confirmButtonColor='default'
        errorMessage={
          isError
            ? '탈퇴 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'
            : undefined
        }
        lockWhilePending
        onConfirm={async () => {
          await withdraw();
          signOut();
          setIsCompleted(true);
        }}
      />
      {/* 홈이 뜰 때까지 모달을 유지하려고 open은 바꾸지 않는다. */}
      <Modal
        open={isCompleted}
        onOpenChange={() => router.replace('/')}
        title='탈퇴가 완료되었습니다.'
        showDescription
        description='Folioo가 당신의 커리어를 응원해요!'
        dismiss='auto'
      />
    </>
  );
}
