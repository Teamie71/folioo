import { ReactNode } from 'react';
import { SidebarLayout } from '@/components/layout/SidebarLayout';

export default function PolicyLayout({ children }: { children: ReactNode }) {
  return <SidebarLayout>{children}</SidebarLayout>;
}
