import { ReactNode } from 'react';
import { LoginRequiredGuard } from '@/components/common/LoginRequiredGuard';

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return <LoginRequiredGuard>{children}</LoginRequiredGuard>;
}
