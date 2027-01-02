'use client';

import { ErrorContent } from '@/components/common/ErrorContent';
import { SidebarLayout } from '@/components/layout/SidebarLayout';

export default function Error() {
  return (
    <SidebarLayout showDivider={false} showFeedbackRequest={false}>
      <ErrorContent />
    </SidebarLayout>
  );
}
