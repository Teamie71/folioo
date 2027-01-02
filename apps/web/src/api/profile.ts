import { mockResponse } from '@/lib/mockResponse';
import { mockProfile } from '@/mocks/profile';

export type Profile = {
  name: string;
  socialAccount: {
    type: 'kakao' | 'naver';
    email: string | null;
  };
  phoneNumber: string | null;
  isMarketingAgreed: boolean;
};

export type TermsAgreement = {
  isServiceAgreed: boolean;
  isPrivacyAgreed: boolean;
  isMarketingAgreed: boolean;
};

// TODO(api): API를 연결하면 삭제한다. 새로고침하기 전까지 저장한 값을 기억한다.
let savedProfile = mockProfile;

// TODO(api): 프로필 조회 API를 연결하고, 응답을 Profile로 바꿔 돌려준다.
export function getProfile(): Promise<Profile> {
  return mockResponse(savedProfile);
}

// TODO(api): 이름 수정 API를 연결한다.
export async function updateProfileName(name: string): Promise<void> {
  await mockResponse(null);
  savedProfile = { ...savedProfile, name };
}

// TODO(api): 마케팅 정보 수신 동의 변경 API를 연결한다.
export async function updateMarketingAgreement(
  isMarketingAgreed: boolean,
): Promise<void> {
  await mockResponse(null);
  savedProfile = { ...savedProfile, isMarketingAgreed };
}

// TODO(api): 약관 동의 API를 연결한다.
export async function agreeTerms({
  isMarketingAgreed,
}: TermsAgreement): Promise<void> {
  await mockResponse(null);
  savedProfile = { ...savedProfile, isMarketingAgreed };
}

// TODO(api): 회원 탈퇴 API를 연결한다. 레거시 API는 탈퇴 이유를 받지 않는다.
export async function withdraw(): Promise<void> {
  await mockResponse(null);
  savedProfile = mockProfile;
}
