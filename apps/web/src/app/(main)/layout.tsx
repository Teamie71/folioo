import { ReactNode } from 'react';
import { SidebarLayout } from '@/components/layout/SidebarLayout';

export default function MainLayout({ children }: { children: ReactNode }) {
  return <SidebarLayout>{children}</SidebarLayout>;
}
