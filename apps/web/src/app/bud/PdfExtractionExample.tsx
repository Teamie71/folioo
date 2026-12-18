'use client';

import { useState } from 'react';
import { color, text, vars } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { LoadingSpinnerIcon } from '@/components/bud/Icons';
import { Tabs } from '@/components/bud/Select/Tabs';
import { Icon } from '@/components/ui/icon';
import { pdfExtractionTabs } from './PdfExtractionExample.css';

export type PdfExtractionStage = 'idle' | 'pending' | 'failed' | 'restored';

const activities = [
  {
    label: '활동 A',
    summary:
      '사용자 인터뷰를 진행해 서비스 이용 중 불편했던 지점을 구체화했어요.',
  },
  {
    label: '활동 B',
    summary: '반복되는 문의를 유형별로 분석하고 안내 문구를 개선했어요.',
  },
  {
    label: '활동 C',
    summary: '팀의 문서 작성 방식을 정리해 공용 템플릿을 만들었어요.',
  },
];
const categories = ['상세정보', '담당업무', '문제해결', '배운 점'];

export function PdfExtractionExample({
  stage,
  onRetry,
}: {
  stage: Exclude<PdfExtractionStage, 'idle'>;
  onRetry: () => void;
}) {
  const [content, setContent] = useState<Record<string, string>>({});

  return (
    <section className='grid max-w-[66rem] gap-2'>
      <h4 className={`${text.header.h5} ${color.text.default}`}>
        PDF 포트폴리오 텍스트 정리
      </h4>
      <div
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {stage === 'pending' && (
          <div role='status'>
            <p>업로드하신 파일을 AI가 구조화하여 정리 중이에요.</p>
            <p>페이지를 떠나도 작업은 계속돼요.</p>
          </div>
        )}
        {stage === 'failed' && (
          <div role='alert'>
            <p>포트폴리오를 텍스트로 정리하는 중 오류가 발생했어요.</p>
            <p>아래 버튼을 눌러 다시 시도해주세요.</p>
          </div>
        )}
        {stage === 'restored' && (
          <div>
            <p>
              업로드하신 파일을 AI가 구조화하여 정리했어요. 잘못된 부분이나
              추가하실 부분이 있다면 수정해주세요.
            </p>
            <p>
              삭제한 영역은 복원되지 않고, 자기소개 페이지는 첨삭되지 않아요.
            </p>
          </div>
        )}
      </div>
      {stage === 'pending' && (
        <div className='mt-24 flex justify-center'>
          <Icon
            svg={<LoadingSpinnerIcon focusable={false} />}
            size={80}
            color={vars.color.icon.default}
            className='motion-safe:animate-spin'
          />
        </div>
      )}
      {stage === 'failed' && (
        <div className='mt-24 flex justify-center'>
          <ActionButton size='m' variant='brandOutline' onClick={onRetry}>
            다시 시도하기
          </ActionButton>
        </div>
      )}
      {stage === 'restored' && (
        <div className={`mt-6 min-w-0 ${pdfExtractionTabs}`}>
          <Tabs
            aria-label='PDF 활동 목록'
            defaultValue='1'
            items={activities.map(({ label, summary }, index) => ({
              value: String(index),
              label,
              panel: (
                <Tabs
                  appearance='category'
                  className={color.bg.default}
                  aria-label={label + ' 분류'}
                  items={categories.map((category) => ({
                    value: category,
                    label: category,
                    panel: (
                      <textarea
                        aria-label={label + ' ' + category + ' 텍스트'}
                        value={
                          content[label + category] ??
                          (category === '상세정보' ? summary : '')
                        }
                        onChange={(event) => {
                          const value = event.target.value;
                          setContent((previous) => ({
                            ...previous,
                            [label + category]: value,
                          }));
                        }}
                        maxLength={300}
                        rows={4}
                        className={`w-full resize-y p-4 ${text.caption.caption1.regular} ${color.text.default} ${color.bg.default}`}
                      />
                    ),
                  }))}
                />
              ),
            }))}
          />
        </div>
      )}
    </section>
  );
}
