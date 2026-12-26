'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { color, text, vars } from '@bud-design/tokens';
import { SearchField } from '@/components/bud/TextField/SearchField';
import { EmptyState } from '@/components/bud/Alert/EmptyState';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { CorrectionPortfolioIcon, PlusIcon } from '@/components/bud/Icons';
import { LinkCard, type LinkCardSize } from '@/components/bud/Card/LinkCard';
import * as styles from './LinkCardExamples.css';

const portfolioItems = [
  {
    id: 'portfolio',
    title: '삼성SDI 포트폴리오',
    tag: '영업 마케팅',
    date: '2026-12-16',
  },
  {
    id: 'renewal',
    title: '신규 고객의 첫 구매 전환율을 개선한 모바일 서비스 리뉴얼 프로젝트',
    tag: '프로덕트 디자인',
    date: '2026-12-10',
  },
  {
    id: 'quality',
    title: '2023 삼성SDI 포트폴리오',
    tag: '품질',
    date: '2026-12-09',
  },
  {
    id: 'design',
    title: '새로운 포트폴리오 첨삭',
    tag: '디자인',
    date: '2026-12-08',
  },
  {
    id: 'memory',
    title: 'SK 하이닉스 2023 공채',
    tag: 'R&D',
    date: '2026-12-06',
  },
  {
    id: 'visual',
    title: '새로운 포트폴리오 첨삭',
    tag: '디자인',
    date: '2026-12-03',
  },
];

const mobileItems = [
  {
    id: 'media',
    title: '대중문화와 미디어 팀플',
    tag: '기획',
    date: '2026-12-08',
  },
  {
    id: 'research',
    title: '교내 중고 거래 서비스 사용자 인터뷰와 프로토타입 검증',
    tag: 'UX 리서치',
    date: '2026-12-02',
  },
];

type Example = (typeof portfolioItems)[number];

function preventNavigation(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
}

function ExampleLink({
  item,
  size,
  style,
}: {
  item: Example;
  size: LinkCardSize;
  style?: React.CSSProperties;
}) {
  return (
    <LinkCard
      href='#link-card-examples'
      className={styles.previewLink}
      onClick={preventNavigation}
      onAuxClick={preventNavigation}
      title={item.title}
      tag={item.tag}
      date={item.date}
      size={size}
      style={style}
    />
  );
}

const { shadowColor, spacing } = vars;
const hoverShadow = `inset 0 0 0 1px ${vars.color.border.button}, 0 6px 16px ${shadowColor.overlay}`;
const grid = 'grid items-start gap-6 md:grid-cols-2';

function CorrectionList() {
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');
  const [created, setCreated] = useState<Example[]>([]);
  const nextQuery = query.trim().toLowerCase();

  useEffect(() => {
    if (nextQuery === searchedQuery) return;

    const timer = window.setTimeout(() => setSearchedQuery(nextQuery), 300);
    return () => window.clearTimeout(timer);
  }, [nextQuery, searchedQuery]);

  const entries = [...created, ...portfolioItems];
  const matches = entries.filter(({ title, tag }) =>
    [title, tag].some((value) => value.toLowerCase().includes(searchedQuery)),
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
      },
      ...created,
    ]);
    setQuery('');
    setSearchedQuery('');
  }
  return (
    <>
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
      <form
        role='search'
        aria-label='첨삭 목록 검색'
        onSubmit={(event) => {
          event.preventDefault();
          setSearchedQuery(nextQuery);
        }}
      >
        <SearchField
          aria-label='첨삭 제목 또는 직무 검색'
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </form>
      {matches.length > 0 && (
        <div className={grid} style={{ gap: spacing.xl }}>
          {matches.map((item) => (
            <ExampleLink key={item.id} item={item} size='default' />
          ))}
        </div>
      )}
      <div
        aria-live='polite'
        className={matches.length ? 'sr-only' : undefined}
      >
        {matches.length ? (
          searchedQuery && `검색 결과 ${matches.length}건`
        ) : (
          <EmptyState message='앗, 일치하는 결과가 없어요.' />
        )}
      </div>
    </>
  );
}

export function LinkCardExamples() {
  const sample = portfolioItems[0];

  return (
    <div className='flex w-full max-w-[66rem] min-w-0 flex-col gap-8'>
      <section
        id='link-card-states'
        aria-labelledby='link-card-states-title'
        className='grid min-w-0 scroll-mt-8 gap-4'
      >
        <h4 id='link-card-states-title' className={text.header.h5}>
          크기와 상태
        </h4>
        <div className={grid}>
          <div className='grid min-w-0 gap-3'>
            <h5 className={text.body.body2.semibold}>Default · 기본</h5>
            <ExampleLink item={sample} size='default' />
          </div>
          <div className='grid min-w-0 gap-3'>
            <h5 className={text.body.body2.semibold}>
              Default · 호버 미리보기
            </h5>
            <ExampleLink
              item={sample}
              size='default'
              style={{ boxShadow: hoverShadow }}
            />
          </div>
          <div className='grid w-full max-w-[20.5rem] min-w-0 gap-3'>
            <h5 className={text.body.body2.semibold}>Compact · 기본</h5>
            <ExampleLink item={mobileItems[0]} size='compact' />
          </div>
        </div>
      </section>

      <section
        id='link-card-pc'
        aria-labelledby='link-card-pc-title'
        className='grid min-w-0 scroll-mt-8 gap-6'
      >
        <div className='grid gap-2'>
          <h4 id='link-card-pc-title' className={text.header.h5}>
            PC 첨삭 목록
          </h4>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            제목이나 직무로 검색해 보세요. 새 첨삭은 이 예제에만 추가되며
            새로고침하면 초기화됩니다.
          </p>
        </div>
        <CorrectionList />
      </section>

      <section
        id='link-card-mobile'
        aria-labelledby='link-card-mobile-title'
        className='grid min-w-0 scroll-mt-8 gap-4'
      >
        <h4 id='link-card-mobile-title' className={text.header.h5}>
          모바일 경험 정리 목록
        </h4>
        <div className='grid w-full max-w-[20.5rem] gap-4'>
          {mobileItems.map((item) => (
            <ExampleLink key={item.id} item={item} size='compact' />
          ))}
        </div>
      </section>

      <section
        aria-labelledby='link-card-archived-title'
        className='grid min-w-0 gap-4'
      >
        <h4 id='link-card-archived-title' className={text.header.h5}>
          이전 시안 · 비교용
        </h4>
        <div className={grid}>
          <div className='grid min-w-0 gap-3'>
            <h5 className={text.body.body2.semibold}>PC 첨삭 카드 · 선택</h5>
            <ExampleLink
              item={sample}
              size='default'
              style={{
                paddingBlock: '1.75rem',
                backgroundColor: vars.color.bg.secondary,
                boxShadow: `inset 0 0 0 2px ${vars.color.border.primary}, 0 4px 8px ${shadowColor.overlay}`,
              }}
            />
          </div>
          <div className='grid w-full max-w-[20.5rem] min-w-0 gap-3'>
            <h5 className={text.body.body2.semibold}>모바일 첨삭 카드</h5>
            <ExampleLink
              item={mobileItems[0]}
              size='compact'
              style={{
                boxShadow: `inset 0 0 0 1px ${vars.color.border.button}, 0 4px 8px ${shadowColor.overlay}`,
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
