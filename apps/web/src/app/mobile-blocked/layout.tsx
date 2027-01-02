import type { ReactNode } from 'react';
import { MobileNavbarLayout } from '@/components/layout/MobileNavbarLayout';

export default function MobileBlockedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <MobileNavbarLayout showDivider={false} showFeedbackRequest={false}>
      {children}
    </MobileNavbarLayout>
  );
}
