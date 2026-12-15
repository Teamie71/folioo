'use client';

import { useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { Snackbar, type SnackbarLayout } from '@/components/bud/Alert/Snackbar';

const message = '로그인하고 작성하신 내용을 안전하게 보관해 보세요.';
const mobileMessage = '로그인하고 작성하신 내용을\n안전하게 보관해 보세요.';
const description = '지금 로그인하면 편집한 내용이 그대로 유지돼요.';

function Example({ layout }: { layout: SnackbarLayout }) {
  const [open, setOpen] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const mobile = layout === 'mobile';
  const title = mobile ? '모바일 경험 상세' : 'PC 경험 정리';
  const onDismiss = () => setOpen(false);
  const action = {
    label: '로그인',
    onClick: () => {
      setLoggedIn(true);
      onDismiss();
    },
  };

  return (
    <section aria-label={title} className='flex min-w-0 flex-col gap-[0.5rem]'>
      <h4 className={text.body.body2.semibold}>{title}</h4>
      <div
        className={`flex w-full flex-col items-center justify-end ${radius.lg} ${color.bg.subtle} ${mobile ? 'min-h-[12rem] max-w-[22.5rem]' : 'min-h-[11rem]'}`}
        style={{
          paddingInline: vars.spacing.md,
          paddingBottom: mobile ? vars.spacing.lg : vars.spacing['3xl'],
          gap: mobile ? vars.spacing.md : undefined,
        }}
      >
        {open ? (
          mobile ? (
            <Snackbar
              layout='mobile'
              message={mobileMessage}
              action={action}
              attention
              onDismiss={onDismiss}
            />
          ) : (
            <Snackbar
              message={message}
              description={description}
              action={action}
              attention
              onDismiss={onDismiss}
            />
          )
        ) : (
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() => {
              setLoggedIn(false);
              setOpen(true);
            }}
          >
            로그인 안내 다시 보기
          </ActionButton>
        )}
        {mobile && (
          <span
            className={`flex h-[3rem] items-center self-end ${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            에이전트 버튼 위치
          </span>
        )}
      </div>
      {loggedIn && (
        <p role='status' className={text.caption.caption1.regular}>
          로그인 액션이 실행됐어요.
        </p>
      )}
    </section>
  );
}

export function SnackbarExamples() {
  return (
    <div className='flex flex-col gap-[1.25rem]'>
      <Example layout='desktop' />
      <Example layout='mobile' />
    </div>
  );
}
