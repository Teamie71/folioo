'use client';

import { useEffect, useState } from 'react';
import { color, text } from '@bud-design/tokens';
import { EmptyState, SearchField, Spinner } from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';

const corrections = [
  '포트폴리오 첨삭',
  '프론트엔드 개발자 지원',
  '직무 전환 포트폴리오',
];

function CorrectionSearchResults({ query }: { query: string }) {
  const results = corrections.filter((title) => title.includes(query));

  return (
    <div aria-live='polite' className={query ? 'mt-4' : undefined}>
      {query &&
        (results.length ? (
          <ul
            className={`flex flex-col gap-2 ${text.body.body2.regular} ${color.text.secondary}`}
          >
            {results.map((title) => (
              <li key={title}>{title}</li>
            ))}
          </ul>
        ) : (
          <EmptyState message='앗, 일치하는 결과가 없어요.' />
        ))}
    </div>
  );
}

function CorrectionSearch({
  className = 'max-w-[66rem]',
  label = '첨삭 목록 검색',
}: {
  className?: string;
  label?: string;
}) {
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');

  useEffect(() => {
    const nextQuery = query.trim();
    if (nextQuery === searchedQuery) return;

    const timer = window.setTimeout(() => setSearchedQuery(nextQuery), 300);
    return () => window.clearTimeout(timer);
  }, [query, searchedQuery]);

  return (
    <div className={className}>
      <form
        role='search'
        aria-label={label}
        onSubmit={(event) => {
          event.preventDefault();
          setSearchedQuery(query.trim());
        }}
      >
        <SearchField
          aria-label={label}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </form>
      <CorrectionSearchResults query={searchedQuery} />
    </div>
  );
}

function CorrectionSearchForm() {
  const [submittedQuery, setSubmittedQuery] = useState('');

  return (
    <div className='max-w-[66rem]'>
      <p
        className={`mb-2 ${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        검색어를 입력한 뒤 돋보기를 누르거나 Enter를 누르세요.
      </p>
      <form
        role='search'
        aria-label='제출로 첨삭 검색'
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setSubmittedQuery(String(data.get('query') ?? '').trim());
        }}
      >
        <SearchField name='query' aria-label='제출할 첨삭 검색어' />
      </form>
      <CorrectionSearchResults query={submittedQuery} />
    </div>
  );
}

export function SearchFieldExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Placeholder · 입력 값'>
        <Card title='Placeholder' wide>
          <SearchField className='max-w-[66rem]' aria-label='검색어 입력' />
        </Card>
        <Card title='입력 값' wide>
          <SearchField
            className='max-w-[66rem]'
            aria-label='입력된 검색어 수정'
            defaultValue='포트폴리오'
          />
        </Card>
      </Grid>

      <Grid title='첨삭 목록 · PC'>
        <Card title='메인 · 자동 검색과 즉시 검색' wide>
          <CorrectionSearch />
        </Card>
        <Card title='폼 제출 · 돋보기 또는 Enter' wide>
          <CorrectionSearchForm />
        </Card>
        <Card title='나의 첨삭 없음' wide>
          <SearchField className='max-w-[66rem]' aria-label='나의 첨삭 검색' />
          <EmptyState
            message={
              '아직 진행된 첨삭이 없어요.\n지원 상황에 딱 맞는 첨삭을 경험해보세요!'
            }
          />
        </Card>
        <Card title='검색 결과 없음' wide>
          <SearchField
            className='max-w-[66rem]'
            aria-label='결과가 없는 검색'
          />
          <EmptyState message='앗, 일치하는 결과가 없어요.' />
        </Card>
        <Card title='검색 중' wide>
          <SearchField className='max-w-[66rem]' aria-label='검색 중인 첨삭' />
          <Spinner
            className='self-center'
            size='page'
            aria-label='첨삭 검색 중'
          />
        </Card>
      </Grid>

      <Grid title='첨삭 목록 · 모바일 이전 시안'>
        <Card title='메인'>
          <CorrectionSearch
            className='max-w-[20.5rem]'
            label='모바일 첨삭 목록 검색'
          />
        </Card>
      </Grid>
    </div>
  );
}
