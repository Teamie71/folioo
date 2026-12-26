import { TextButton } from '@/components/bud/Button/TextButton';
import { Tag } from '@/components/bud/Card/Tag';

export function TagExamples() {
  return (
    <>
      <div className='flex flex-wrap items-center gap-3'>
        <Tag label='디자인' />
        <Tag label='영업 마케팅' />
        <Tag label='기획' />
        <div className='max-w-[140px]'>
          <Tag label='디지털 콘텐츠 기획 및 마케팅' />
        </div>
      </div>
      <TextButton
        href='#link-card-states'
        size='s'
        underline
        className='self-start'
      >
        LinkCard 안에서 분류 태그 보기
      </TextButton>
    </>
  );
}
