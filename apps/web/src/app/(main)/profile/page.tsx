import { text } from '@bud-design/tokens';
import { ProfileContent } from '@/components/common/ProfileContent';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';

export default function ProfilePage() {
  return (
    <LayoutContainer>
      <ContentContainer size='sm' className='pt-[1.5rem] pb-[2.5rem]'>
        {/* 모바일에서는 상단바에 제목이 보인다. */}
        <h1 className={`mb-[1.5rem] max-md:sr-only ${text.header.h4}`}>
          프로필
        </h1>
        <ProfileContent layout='page' />
      </ContentContainer>
    </LayoutContainer>
  );
}
