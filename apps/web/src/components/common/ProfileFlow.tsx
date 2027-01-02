'use client';

import { Dialog } from '@/components/bud/Modal/Dialog';
import { ProfileContent } from './ProfileContent';

/** PC에서 프로필을 모달로 보여 준다. 모바일은 `/profile` 페이지를 쓴다. */
export function ProfileFlow({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      layout='profile'
      title='프로필'
    >
      <ProfileContent layout='modal' onNavigate={() => onOpenChange(false)} />
    </Dialog>
  );
}
