'use client';

import { useState } from 'react';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  CorrectionPortfolioIcon,
  PlusIcon,
  SearchIcon,
} from '@/components/bud/Icons';
import { color, radius, text, vars } from '@bud-design/tokens';
import { LinkCard } from '@/components/bud/Card/LinkCard';

const portfolioItems = [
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
    id: 'quality',
    title: '2023 삼성SDI 포트폴리오',
    tag: '품질',
    date: '2026-12-09',
    description: '공정별 불량률을 분석하고 품질 관리 기준을 정리했습니다.',
  },
  {
    id: 'design',
    title: '새로운 포트폴리오 첨삭',
    tag: '디자인',
    date: '2026-12-08',
    description: '모바일 앱 디자인 시스템을 구축한 과정을 정리했습니다.',
  },
  {
    id: 'memory',
    title: 'SK 하이닉스 2023 공채',
    tag: 'R&D',
    date: '2026-12-06',
    description: '반도체 공정 연구와 실험 결과를 정리했습니다.',
  },
  {
    id: 'visual',
    title: '새로운 포트폴리오 첨삭',
    tag: '디자인',
    date: '2026-12-03',
    description: '브랜드 아이덴티티와 캠페인 제작 사례를 정리했습니다.',
  },
];

const mobileItems = [
  {
    id: 'media',
    title: '대중문화와 미디어 팀플',
    tag: '기획',
    date: '2026-12-08',
    description:
      '팀원들과 미디어 이용 습관을 조사하고 발표 자료를 구성했습니다.',
  },
  {
    id: 'research',
    title: '교내 중고 거래 서비스 사용자 인터뷰와 프로토타입 검증',
    tag: 'UX 리서치',
    date: '2026-12-02',
    description:
      '교내 거래 경험이 있는 대학생을 인터뷰하고 거래 단계를 줄였습니다.',
  },
];

type Example = (typeof portfolioItems)[number];

function ExampleLink({
  item,
  compact = false,
  style,
}: {
  item: Example;
  compact?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <LinkCard
      href={`#link-card-${item.id}`}
      title={item.title}
      tag={item.tag}
      date={item.date}
      size={compact ? 'compact' : 'default'}
      style={style}
    />
  );
}

const { shadowColor, spacing } = vars;
const hoverShadow = `inset 0 0 0 1px ${vars.color.border.button}, 0 6px 16px ${shadowColor.overlay}`;
const grid = 'grid items-start gap-6 md:grid-cols-2';

function CorrectionList() {
  const [query, setQuery] = useState('');
  const [created, setCreated] = useState<Example[]>([]);
  const entries = [...created, ...portfolioItems];
  const matches = entries.filter(({ title, tag }) =>
    [title, tag].some((value) =>
      value.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  function addExample() {
    const number = created.length + 1;
    setCreated([
      {
        id: `sample-${number}`,
        title: `새로운 포트폴리오 첨삭 ${number}`,
        tag: '디자인',
        date: new Date().toLocaleDateString('sv-SE', {
          timeZone: 'Asia/Seoul',
        }),
        description: '쇼케이스에서 추가한 첨삭 예시입니다.',
      },
      ...created,
    ]);
    setQuery('');
  }
  return (
    <section className='grid min-w-0 gap-6' aria-label='PC 첨삭 목록'>
      <div className='flex flex-wrap items-center justify-between gap-5'>
        <div className='grid gap-3'>
          <h5 className={`flex items-center gap-4 ${text.header.h4}`}>
            <CorrectionPortfolioIcon width={32} height={32} aria-hidden />
            포트폴리오 첨삭
          </h5>
          <p className={`${text.body.body1.regular} ${color.text.secondary}`}>
            지원하는 포지션에 딱 맞는 서류를 만들 수 있도록,
            <br />
            AI 컨설턴트가 포트폴리오를 첨삭해드려요.
          </p>
        </div>
        <ActionButton
          size='xl'
          variant='elevated'
          icon={<PlusIcon />}
          onClick={addExample}
        >
          새로운 포트폴리오 첨삭 시작하기
        </ActionButton>
      </div>
      <h5 className={text.header.h5}>나의 첨삭</h5>
      <label
        className={`flex h-12 min-w-0 items-center gap-3 border px-5 focus-within:outline-2 ${radius.full} ${color.border.placeholder}`}
      >
        <input
          type='search'
          aria-label='첨삭 제목 또는 직무 검색'
          className={`min-w-0 flex-1 outline-none ${text.body.body2.regular}`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='검색어를 입력하세요.'
        />
        <SearchIcon aria-hidden color='default' />
      </label>
      <div className={grid} style={{ gap: spacing.xl }}>
        {matches.map((item) => (
          <ExampleLink key={item.id} item={item} />
        ))}
      </div>
      {!matches.length && (
        <p role='status' className={color.text.secondary}>
          검색 결과가 없습니다.
        </p>
      )}
      <Details items={created} />
    </section>
  );
}

export function LinkCardExamples() {
  const sample = portfolioItems[0];
  return (
    <div className='flex w-full max-w-[66rem] flex-col gap-8'>
      <h4 className={text.header.h5}>PC 첨삭 카드 · 상태 비교</h4>
      <div className={grid}>
        <div className='grid min-w-0 gap-3'>
          <span className={text.body.body2.semibold}>기본</span>
          <ExampleLink item={sample} />
        </div>
        <div className='grid min-w-0 gap-3'>
          <span className={text.body.body2.semibold}>호버 미리보기</span>
          <ExampleLink item={sample} style={{ boxShadow: hoverShadow }} />
        </div>
      </div>
      <h4 className={text.header.h5}>Default · PC 첨삭 목록</h4>
      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        제목이나 직무로 검색해 보세요. 새 첨삭은 이 예제에만 추가되며
        새로고침하면 초기화됩니다.
      </p>
      <CorrectionList />
      <h4 className={text.header.h5}>Compact · 모바일 경험정리 목록</h4>
      <div className='grid max-w-[20.5rem] gap-4'>
        {mobileItems.map(({ id, title, tag, date }) => (
          <LinkCard
            key={id}
            size='compact'
            href={`#link-card-${id}`}
            title={title}
            tag={tag}
            date={date}
          />
        ))}
      </div>
      <h4 className={text.header.h5}>이전 시안 · 비교용</h4>
      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        현재 LinkCard에는 선택 상태가 없으며 Compact에는 그림자를 적용하지
        않습니다.
      </p>
      <div className={grid}>
        <div className='grid min-w-0 gap-3'>
          <span>PC 첨삭 카드 · 선택</span>
          <ExampleLink
            item={sample}
            style={{
              paddingBlock: '1.75rem',
              backgroundColor: vars.color.bg.secondary,
              boxShadow: `inset 0 0 0 2px ${vars.color.border.primary}, 0 4px 8px ${shadowColor.overlay}`,
            }}
          />
        </div>
        <div className='grid max-w-[20.5rem] min-w-0 gap-3'>
          <span>모바일 첨삭 카드</span>
          <ExampleLink
            compact
            item={mobileItems[0]}
            style={{
              boxShadow: `inset 0 0 0 1px ${vars.color.border.button}, 0 4px 8px ${shadowColor.overlay}`,
            }}
          />
        </div>
      </div>
      <Details items={[...portfolioItems, ...mobileItems]} />
    </div>
  );
}

function Details({ items }: { items: Example[] }) {
  return (
    <>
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
    </>
  );
}
