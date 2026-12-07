import { color, text } from '@bud-design/tokens';

const RESULT_MESSAGES: Record<
  string,
  { copy: string; role?: 'status' | 'alert' }
> = {
  loading: {
    role: 'status',
    copy: '연결 결과를 확인하고 있어요.',
  },
  success: {
    copy: '카카오톡 계정 연결이 완료됐어요.\n카카오톡으로 돌아가 /활동변경을 보내 활동을 선택해 주세요.',
  },
  canceled: {
    role: 'alert',
    copy: '카카오 인증이 취소됐어요.',
  },
  failed: {
    role: 'alert',
    copy: '카카오톡 계정을 연결하지 못했어요. 다시 시도해 주세요.',
  },
  expired: {
    role: 'alert',
    copy: '연결 정보가 만료됐거나 유효하지 않아요. 다시 연결해 주세요.',
  },
  'other-account': {
    role: 'alert',
    copy: '이 카카오 계정은 다른 Folioo 계정에 연결되어 있어요.',
  },
  'already-linked': {
    role: 'alert',
    copy: '현재 Folioo 계정에는 다른 카카오 계정이 이미 연결되어 있어요.',
  },
};

export default async function KakaoLinkResultPage({
  searchParams,
}: PageProps<'/kakao-channel/link/result'>) {
  const preview =
    process.env.NODE_ENV === 'development'
      ? (await searchParams).preview
      : undefined;
  const { copy, role } =
    typeof preview === 'string' && Object.hasOwn(RESULT_MESSAGES, preview)
      ? RESULT_MESSAGES[preview]
      : RESULT_MESSAGES.loading;

  return (
    <>
      <h1 className={`${text.header.h3} ${color.text.default}`}>
        카카오톡 계정 연결
      </h1>
      <p role={role}>{copy}</p>
    </>
  );
}
