import { color, radius } from '@bud-design/tokens';
import type { Profile } from '@/api/profile';
import { KakaoIcon, NaverIcon } from '@/components/bud/Icons';

const BADGE = {
  kakao: {
    background: color.social.kakao,
    logo: <KakaoIcon color='strong' width={12} height={12} />,
  },
  naver: {
    background: color.social.naver,
    logo: <NaverIcon color='inverse' width={10} height={10} />,
  },
};

/** 이메일 앞에서 가입한 소셜 계정을 알려 주는 20px 원형 로고 */
export function SocialBadge({
  type,
}: {
  type: Profile['socialAccount']['type'];
}) {
  const { background, logo } = BADGE[type];

  return (
    <span
      aria-hidden
      className={`grid size-[1.25rem] place-items-center ${radius.full} ${background}`}
    >
      {logo}
    </span>
  );
}
