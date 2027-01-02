'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getProfile,
  updateMarketingAgreement,
  updateProfileName,
  type Profile,
} from '@/api/profile';
import { useAuth } from './useAuth';

const PROFILE_KEY = ['profile'];

export function useProfile() {
  const { status } = useAuth();

  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: getProfile,
    enabled: status === 'signedIn',
  });
}

/** 저장한 이름은 사이드바와 모바일 메뉴에도 바로 반영된다. */
export function useUpdateProfileName() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateProfileName,
    onSuccess: (_, name) =>
      queryClient.setQueryData<Profile>(
        PROFILE_KEY,
        (profile) => profile && { ...profile, name },
      ),
  });
}

export function useUpdateMarketingAgreement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateMarketingAgreement,
    // 빠르게 여러 번 눌러도 누른 순서대로 저장한다.
    scope: { id: 'marketing-agreement' },
    onSuccess: (_, isMarketingAgreed) =>
      queryClient.setQueryData<Profile>(
        PROFILE_KEY,
        (profile) => profile && { ...profile, isMarketingAgreed },
      ),
  });
}
