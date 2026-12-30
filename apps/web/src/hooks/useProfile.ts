'use client';

import { useQuery } from '@tanstack/react-query';
import { getProfile } from '@/api/profile';
import { useAuth } from './useAuth';

export function useProfile() {
  const { status } = useAuth();

  return useQuery({
    queryKey: ['profile'],
    queryFn: getProfile,
    enabled: status === 'signedIn',
  });
}
