'use client';

import { useProfile } from '@/hooks/useProfile';

// 임시 홈에서 useProfile과 ?preview=loading | error 동작을 확인하는 예시. 랜딩을 이관할 때 함께 삭제한다.
export function ProfileExample() {
  const { data: profile, isLoading, isError } = useProfile();

  if (isLoading) return <p>프로필을 불러오는 중이에요.</p>;
  if (isError) return <p role='alert'>프로필을 불러오지 못했어요.</p>;
  if (!profile) return <p>로그인하면 프로필이 보여요.</p>;
  return (
    <p>
      {profile.name} · {profile.socialAccount.email}
    </p>
  );
}
