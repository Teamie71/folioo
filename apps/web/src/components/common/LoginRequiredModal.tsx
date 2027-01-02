'use client';

import { useRouter } from 'next/navigation';
import { Modal } from '@/components/bud/Modal/Modal';

/** 2초 동안 보여준 뒤 로그인 화면으로 보낸다. 사용자가 직접 닫을 수 없다. */
export function LoginRequiredModal({
  open,
  replace = false,
}: {
  open: boolean;
  /** 로그인 화면에서 뒤로 갔을 때 지금 화면으로 돌아오지 않게 한다. */
  replace?: boolean;
}) {
  const router = useRouter();

  // 로그인 화면이 뜰 때까지 모달을 유지하려고 open은 바꾸지 않는다.
  const moveToLogin = () => {
    const { pathname, search } = window.location;
    const loginUrl = `/login?redirect_to=${encodeURIComponent(pathname + search)}`;
    if (replace) router.replace(loginUrl);
    else router.push(loginUrl);
  };

  return (
    <Modal
      open={open}
      onOpenChange={moveToLogin}
      title='로그인이 필요한 서비스입니다.'
      dismiss='auto'
    />
  );
}
