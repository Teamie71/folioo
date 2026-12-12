'use client';

import { useId, useState } from 'react';
import { Toggle } from '@/components/bud/Select/Toggle';
import { text } from '@bud-design/tokens';

const correctionOptions = [
  { value: 'reduce', label: '축소 또는 제외' },
  { value: 'emphasize', label: '구체화하여 강조' },
] as const;

export function ToggleExamples() {
  const id = useId();
  const [view, setView] = useState<'list' | 'map'>('list');
  const views = [
    {
      value: 'list',
      label: '리스트 뷰',
      id: `${id}-list-tab`,
      panelId: `${id}-list-panel`,
    },
    {
      value: 'map',
      label: '맵 뷰',
      id: `${id}-map-tab`,
      panelId: `${id}-map-panel`,
    },
  ] as const;

  return (
    <div className='flex flex-col items-start gap-[1.5rem]'>
      <Toggle label='마케팅 정보 수신 동의' />
      <div className='flex flex-col items-start gap-[0.75rem]'>
        <Toggle
          appearance='segmented'
          semantics='tabs'
          aria-label='경험 보기 방식'
          options={views}
          value={view}
          onValueChange={setView}
        />
        {views.map(({ value, label, id: tabId, panelId }) => (
          <div
            key={value}
            role='tabpanel'
            id={panelId}
            aria-labelledby={tabId}
            hidden={view !== value}
            tabIndex={0}
            className={text.body.body2.regular}
          >
            {label}
          </div>
        ))}
      </div>
      <div className='w-full max-w-[36rem]'>
        <Toggle
          appearance='pill'
          aria-label='첨삭 유형'
          options={correctionOptions}
          defaultValue='reduce'
        />
      </div>
    </div>
  );
}
