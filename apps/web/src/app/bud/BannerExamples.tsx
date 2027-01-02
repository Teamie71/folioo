'use client';

import { useState, type MouseEvent, type ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { Banner, type BannerLayout } from '@/components/bud/Alert/Banner';

// Figma OBT 피드백 공지 시안 문구. 모바일 끝의 "→"는 액션이 있으면 Banner가 붙인다.
const desktopMessage = (
  <>
    Beta 기간 한정! 베스트 피드백 선정 시 <strong>배민 1만원권</strong>을
    드립니다.
  </>
);
const mobileMessage = (
  <>
    사용 후기 남기고, <strong>배민 1만원권</strong> 받기
  </>
);

function ExampleCard({
  title,
  log,
  children,
}: {
  title: string;
  log: string | null;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className='flex min-w-0 flex-col gap-[0.5rem]'>
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
      <p
        role='status'
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {log ?? ' '}
      </p>
    </section>
  );
}

function ObtExample({ layout }: { layout: BannerLayout }) {
  const [open, setOpen] = useState(true);
  const [log, setLog] = useState<string | null>(null);
  const mobile = layout === 'mobile';

  const goFeedback = (event: MouseEvent<HTMLAnchorElement>) => {
    // 쇼케이스에서는 이동하지 않고 실행 결과만 표시한다.
    event.preventDefault();
    setLog('피드백 페이지로 이동');
  };
  const dismiss = () => {
    setOpen(false);
    setLog('공지를 닫음');
  };

  return (
    <ExampleCard
      title={mobile ? 'OBT 피드백 공지 모바일' : 'OBT 피드백 공지 PC'}
      log={log}
    >
      <div
        className={`flex w-full flex-col overflow-hidden ${radius.lg} ${color.bg.subtle} ${mobile ? 'max-w-[22.5rem]' : ''}`}
      >
        <div
          className={`flex h-[3.25rem] items-center px-[1rem] ${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {mobile ? '모바일 내비게이션' : '내비게이션'}
        </div>
        {open ? (
          mobile ? (
            <Banner
              layout='mobile'
              tag='Beta'
              message={mobileMessage}
              action={{
                label: '피드백 남기기',
                href: '/feedback',
                onClick: goFeedback,
              }}
              onDismiss={dismiss}
            />
          ) : (
            <Banner
              tag='Beta'
              message={desktopMessage}
              action={{
                label: '피드백 남기기 →',
                href: '/feedback',
                onClick: goFeedback,
              }}
              onDismiss={dismiss}
              contentWidth={1056}
            />
          )
        ) : (
          <div className='flex justify-center p-[1rem]'>
            <ActionButton
              size='m'
              variant='neutralOutline'
              onClick={() => {
                setOpen(true);
                setLog(null);
              }}
            >
              공지 다시 보기
            </ActionButton>
          </div>
        )}
        <div className='h-[4rem]' />
      </div>
    </ExampleCard>
  );
}

export function BannerExamples() {
  return (
    <div className='flex flex-col gap-[2rem]'>
      <ObtExample layout='desktop' />
      <ObtExample layout='mobile' />
      <ExampleCard title='메시지만 (Tag · 액션 · 닫기 생략)' log={null}>
        <div className='flex flex-col gap-[1rem]'>
          <Banner message={desktopMessage} />
          <div className='w-full max-w-[22.5rem]'>
            <Banner layout='mobile' message={mobileMessage} />
          </div>
        </div>
      </ExampleCard>
    </div>
  );
}
