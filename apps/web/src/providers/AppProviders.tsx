'use client';

import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TempAuthToggle } from '@/components/temp/TempAuthToggle';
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

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === 'development' && <TempAuthToggle />}
    </QueryClientProvider>
  );
}
