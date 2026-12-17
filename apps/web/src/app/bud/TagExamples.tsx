import { LinkCard } from '@/components/bud/Card/LinkCard';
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
      <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,32.25rem)_minmax(0,20.5rem)]'>
        <LinkCard
          href='#link-card-portfolio'
          title='삼성SDI 포트폴리오'
          tag='영업 마케팅'
          date='2026-12-16'
        />
        <LinkCard
          size='compact'
          className='max-w-[20.5rem]'
          href='#link-card-media'
          title='대중문화와 미디어 팀플'
          tag='기획'
          date='2026-12-08'
        />
      </div>
    </>
  );
}
