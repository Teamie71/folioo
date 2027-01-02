'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  agreeTerms,
  getProfile,
  updateMarketingAgreement,
  updateProfileName,
  withdraw,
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

/** 가입할 때 고른 마케팅 수신 동의가 프로필에도 반영된다. */
export function useAgreeTerms() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: agreeTerms,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PROFILE_KEY }),
  });
}

/** 탈퇴한 뒤에는 바로 로그아웃해야 한다. */
export function useWithdraw() {
  return useMutation({ mutationFn: withdraw });
}
