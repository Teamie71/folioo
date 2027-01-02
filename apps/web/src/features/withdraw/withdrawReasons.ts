export const OTHER_REASON = 'other';

type WithdrawReason = {
  value: string;
  label: string;
  /** 이 이유를 골랐을 때 보여 주는 안내 */
  guide?: {
    text: string;
    link?: { label: string; href: string; isExternal?: boolean };
  };
};

// TODO(copy): 기획서에서 이용권 기능이 폐기되어 이용권 문구를 확인해야 한다. 지금은 레거시 문구를 쓴다.
export const WITHDRAW_REASONS: WithdrawReason[] = [
  {
    value: 'hired',
    label: '이미 취업에 성공했어요.',
    guide: {
      text: 'Folioo는 신입과 주니어가 각각 특화된 결과물을 얻을 수 있도록 기능을 개선하고 있어요.\n계정을 유지하고, 추후 이직 준비 시에 다시 찾아주시면 어떨까요?\n기록이 유지되면 더 좋은 결과물을 기대하실 수 있을 거예요!',
    },
  },
  {
    value: 'price',
    label: '이용권 금액이 너무 비싸요.',
    guide: {
      text: 'Folioo 공식 인스타그램 계정 (@folioo_ai)에 업데이트 되는 이벤트를 확인하고,\n참여하여 무료 이용권을 받아보세요!',
      link: {
        label: '공식 인스타그램 계정 확인하기',
        href: 'https://www.instagram.com/folioo_ai',
        isExternal: true,
      },
    },
  },
  {
    value: 'quality',
    label: '생성된 결과물이 마음에 들지 않아요.',
    guide: {
      text: 'Folioo의 기능이 만족스럽지 않으셨다니 진심으로 죄송해요.\n기능을 개선할 수 있도록 피드백을 남겨주시면, 더 좋은 결과물을 얻으실 수 있도록 노력할게요.\n계정을 유지하고, 추후 기능 업데이트 시에 다시 찾아주시면 어떨까요?',
      link: { label: '피드백 남기러 가기 →', href: '/feedback' },
    },
  },
  { value: OTHER_REASON, label: '기타' },
];
