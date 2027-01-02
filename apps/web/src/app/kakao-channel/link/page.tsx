import { KakaoIcon } from '@/components/bud/Icons';
import { LoginRequiredGuard } from '@/components/common/LoginRequiredGuard';
import { Icon } from '@/components/ui/icon';
import { color, text, vars } from '@bud-design/tokens';

const ENTRY_MESSAGES: Record<
  string,
  { copy: string; role?: 'status' | 'alert' }
> = {
  checking: {
    role: 'status',
    copy: '연결 상태를 확인하고 있어요.',
  },
  available: {
    copy: '카카오 계정을 연결하면 Folioo 채널에서 경험을 정리할 수 있어요.',
  },
  linked: {
    copy: '이미 Folioo 계정과 카카오톡이 연결되어 있어요.\n카카오톡으로 돌아가 /활동변경을 보내 활동을 선택해 주세요.',
  },
  'status-error': {
    role: 'alert',
    copy: '카카오톡 연결 상태를 확인하지 못했어요. 다시 시도해 주세요.',
  },
  'authorize-error': {
    role: 'alert',
    copy: '카카오 계정 연결을 시작하지 못했어요. 다시 시도해 주세요.',
  },
};

export default async function KakaoLinkEntryPage({
  searchParams,
}: PageProps<'/kakao-channel/link'>) {
  const preview =
    process.env.NODE_ENV === 'development'
      ? (await searchParams).preview
      : undefined;
  const { copy, role } =
    typeof preview === 'string' && Object.hasOwn(ENTRY_MESSAGES, preview)
      ? ENTRY_MESSAGES[preview]
      : ENTRY_MESSAGES.available;

  return (
    <LoginRequiredGuard>
      <div className='flex flex-col items-center gap-[1.5rem]'>
        <span
          className={`flex size-[3.5rem] items-center justify-center rounded-[0.875rem] ${color.social.kakao}`}
        >
          <Icon svg={<KakaoIcon />} size={20} color={vars.color.icon.strong} />
        </span>
        <h1 className={`${text.header.h3} ${color.text.default}`}>
          카카오톡 계정 연결
        </h1>
      </div>
      <p
        role={role}
        className={role === 'alert' ? color.text.error : undefined}
      >
        {copy}
      </p>
    </LoginRequiredGuard>
  );
}
