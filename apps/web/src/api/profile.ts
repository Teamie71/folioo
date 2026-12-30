import { mockResponse } from '@/lib/mockResponse';
import { mockProfile } from '@/mocks/profile';

export type Profile = {
  name: string;
  socialAccount: {
    type: 'kakao' | 'naver' | 'google';
    email: string | null;
  };
  phoneNumber: string | null;
  isMarketingAgreed: boolean;
};

// TODO(api): 프로필 조회 API를 연결하고, 응답을 Profile로 바꿔 돌려준다.
export function getProfile(): Promise<Profile> {
  return mockResponse(mockProfile);
}
