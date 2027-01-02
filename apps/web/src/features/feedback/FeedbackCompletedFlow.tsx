'use client';

import { RewardCheckIcon } from '@/components/bud/Icons';
import { Dialog } from '@/components/bud/Modal/Dialog';
import { useGoBack } from '@/hooks/useGoBack';

/** 제출을 마쳤다고 알리고, 닫으면 피드백 화면에 들어오기 전 화면으로 보낸다. */
export function FeedbackCompletedFlow({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const goBack = useGoBack();

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) goBack();
      }}
      layout='feedback-submitted'
      title='피드백 제출 완료!'
      icon={<RewardCheckIcon className='size-[3.75rem]' />}
    >
      <p className='break-keep'>
        소중한 의견을 남겨주셔서 감사합니다.
        <br />
        보내주신 의견을 바탕으로 더 나은 Folioo를 만들어 나가겠습니다.
      </p>
      <p className='mt-[1.75rem]'>Folioo가 당신의 커리어를 응원해요!</p>
    </Dialog>
  );
}
