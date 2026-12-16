import { text, vars } from '@bud-design/tokens';
import { LinkCard } from '@/components/bud/Card/LinkCard';

const items = [
  {
    id: 'portfolio',
    title: '삼성SDI 포트폴리오',
    tag: '영업 마케팅',
    date: '2026-12-16',
    description: '신규 거래처 발굴 과정과 영업 성과를 정리한 포트폴리오입니다.',
  },
  {
    id: 'renewal',
    title: '신규 고객의 첫 구매 전환율을 개선한 모바일 서비스 리뉴얼 프로젝트',
    tag: '프로덕트 디자인',
    date: '2026-12-10',
    description:
      '가입부터 결제까지 사용자가 이탈한 구간을 분석하고 구매 단계를 줄였습니다.',
  },
  {
    id: 'media',
    title: '대중문화와 미디어 팀플',
    tag: '기획',
    date: '2026-12-08',
    description:
      '팀원들과 미디어 이용 습관을 조사하고 발표 자료를 구성했습니다.',
  },
];

export function LinkCardExamples() {
  const [portfolio, renewal, media] = items;
  return (
    <div className='flex flex-col gap-6'>
      <h4 className={text.header.h5}>Default · PC 첨삭 목록</h4>
      <div
        className='grid items-start md:grid-cols-2'
        style={{ gap: vars.spacing.xl }}
      >
        {[portfolio, renewal].map(({ id, title, tag, date }) => (
          <LinkCard
            key={id}
            href={`#link-card-${id}`}
            title={title}
            tag={tag}
            date={date}
          />
        ))}
      </div>
      <h4 className={text.header.h5}>Compact · 모바일 경험정리 목록</h4>
      <LinkCard
        className='w-full max-w-[328px]'
        size='compact'
        href={`#link-card-${media.id}`}
        title={media.title}
        tag={media.tag}
        date={media.date}
      />
      {items.map(({ id, title, description }) => (
        <section
          key={id}
          id={`link-card-${id}`}
          tabIndex={-1}
          className='hidden scroll-mt-8 flex-col gap-3 target:flex'
        >
          <h4 className={text.header.h5}>{title}</h4>
          <p className={text.body.body2.regular}>{description}</p>
          <a href='#link-card' className='underline'>
            LinkCard 목록으로 돌아가기
          </a>
        </section>
      ))}
    </div>
  );
}
