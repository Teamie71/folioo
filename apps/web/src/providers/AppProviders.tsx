'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TempAuthToggle } from '@/components/temp/TempAuthToggle';
import { getAuthStatus, subscribeAuthStatus } from '@/lib/authStore';
import { PreviewError } from '@/lib/mockResponse';

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        retry: (failureCount, error) =>
          !(error instanceof PreviewError) && failureCount < 3,
      },
    },
  });
}

export function AppProviders({ children }: { children: ReactNode }) {
  // 서버에서 사용자끼리 캐시를 공유하지 않도록 앱마다 하나씩 만든다.
  const [queryClient] = useState(createQueryClient);

  // 이전 사용자의 데이터가 다음 화면이나 계정에 남지 않게 한다. 다른 탭에서 로그아웃해도 비운다.
  useEffect(
    () =>
      subscribeAuthStatus(() => {
        if (getAuthStatus() !== 'signedIn') queryClient.clear();
      }),
    [queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === 'development' && <TempAuthToggle />}
    </QueryClientProvider>
  );
}
