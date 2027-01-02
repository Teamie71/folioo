import { ErrorContent } from '@/components/common/ErrorContent';
import { SidebarLayout } from '@/components/layout/SidebarLayout';

export default function NotFound() {
  return (
    <SidebarLayout showDivider={false}>
      <ErrorContent />
    </SidebarLayout>
  );
}
