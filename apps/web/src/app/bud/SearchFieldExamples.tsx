'use client';

import { useState } from 'react';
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

function CorrectionSearch() {
  const [query, setQuery] = useState('');
  const results = corrections.filter((title) => title.includes(query.trim()));

  return (
    <div className='max-w-[66rem]'>
      <SearchField
        aria-label='첨삭 목록 검색'
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
      />
      <div aria-live='polite' className={query.trim() ? 'mt-4' : undefined}>
        {query.trim() &&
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
    </div>
  );
}

export function SearchFieldExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Placeholder · 입력 값'>
        <Card title='Placeholder'>
          <SearchField aria-label='검색어 입력' />
        </Card>
        <Card title='입력 값'>
          <SearchField
            aria-label='입력된 검색어 수정'
            defaultValue='포트폴리오'
          />
        </Card>
      </Grid>

      <Grid title='첨삭 목록 · PC'>
        <Card title='메인' wide>
          <CorrectionSearch />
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
          <SearchField
            className='max-w-[20.5rem]'
            aria-label='모바일 첨삭 목록 검색'
          />
        </Card>
      </Grid>
    </div>
  );
}
