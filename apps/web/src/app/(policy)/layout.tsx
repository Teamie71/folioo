import { ReactNode } from 'react';
import { FooterLayout } from '@/components/layout/FooterLayout';
import { SidebarLayout } from '@/components/layout/SidebarLayout';

export default function PolicyLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarLayout>
      <FooterLayout>{children}</FooterLayout>
    </SidebarLayout>
  );
}
