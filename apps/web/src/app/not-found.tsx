import { SidebarLayout } from '@/components/layout/SidebarLayout';
import NotFoundClient from './NotFoundClient';
import NotFoundClientMobile from './NotFoundClientMobile';

export default function NotFound() {
  return (
    <SidebarLayout>
      <div className='max-md:hidden'>
        <NotFoundClient />
      </div>
      <div className='md:hidden'>
        <NotFoundClientMobile />
      </div>
    </SidebarLayout>
  );
}
