import type { Profile } from '@/api/profile';

export const mockProfile: Profile = {
  name: '김폴리',
  socialAccount: { type: 'kakao', email: 'folioo@example.com' },
  phoneNumber: '010-0000-0000',
  isMarketingAgreed: true,
};
