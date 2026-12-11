import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CheckIcon,
  ChevronRightIcon,
  ReplayIcon,
} from '@/components/bud/Icons';
import { color, text, vars } from '@bud-design/tokens';
import { ActionButton } from '@bud-design/ui';
import { TextButton } from '@/components/bud/Button/TextButton';

const wait = (ms = 2000) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function HeaderCell({ children }: { children: ReactNode }) {
  return (
    <th
      className={`${text.caption.caption1.semibold} ${color.text.secondary} px-[1rem] py-[0.75rem] text-left whitespace-nowrap`}
    >
      {children}
    </th>
  );
}

function RowHeader({ title, meta }: { title: string; meta: string }) {
  return (
    <th className='px-[1rem] py-[1rem] text-left align-middle whitespace-nowrap'>
      <div className={text.body.body2.semibold}>{title}</div>
      <div
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {meta}
      </div>
    </th>
  );
}

const rows: {
  title: string;
  meta: string;
  render: (state: { disabled?: boolean; loading?: boolean }) => ReactNode;
}[] = [
  {
    title: '피드백 남기기',
    meta: 'M · Primary · Trailing · 링크',
    render: (state) => (
      <TextButton
        href='#text-button'
        icon={<ChevronRightIcon />}
        iconPosition='trailing'
        {...state}
      >
        피드백 남기기
      </TextButton>
    ),
  },
  {
    title: '나중에 하기',
    meta: 'S · Secondary · Underline',
    render: (state) => (
      <TextButton size='s' color='secondary' underline {...state}>
        나중에 하기
      </TextButton>
    ),
  },
  {
    title: '이전으로 되돌리기',
    meta: "preset='revert'",
    render: (state) => (
      <TextButton preset='revert' icon={<ReplayIcon />} {...state}>
        이전으로 되돌리기
      </TextButton>
    ),
  },
];

/** 사용처 조합 × 상태. Hover·Pressed·Focus visible은 Default 열에서 입력으로 확인한다. */
export function TextButtonStateTable() {
  return (
    <div
      className={`overflow-x-auto rounded-[0.75rem] border ${color.border.divider}`}
    >
      <table className='w-full border-collapse'>
        <thead>
          <tr className={`border-b ${color.border.divider} ${color.bg.subtle}`}>
            <HeaderCell>사용처 · 선택</HeaderCell>
            <HeaderCell>Default · Hover · Pressed · Focus visible</HeaderCell>
            <HeaderCell>Disabled</HeaderCell>
            <HeaderCell>Loading (요청 중)</HeaderCell>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.title}
              className={`border-b last:border-b-0 ${color.border.divider}`}
            >
              <RowHeader title={row.title} meta={row.meta} />
              <td className='px-[1rem] py-[1rem]'>{row.render({})}</td>
              <td className='px-[1rem] py-[1rem]'>
                {row.render({ disabled: true })}
              </td>
              <td className='px-[1rem] py-[1rem]'>
                {row.render({ loading: true })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col items-start gap-3 rounded-lg border p-4 ${color.bg.default} ${color.border.divider}`}
    >
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
    </section>
  );
}

function LaterExample() {
  const [open, setOpen] = useState(true);
  return (
    <Example title='카카오 이동 모달 나중에 하기'>
      {open ? (
        <TextButton
          size='s'
          color='secondary'
          underline
          onClick={() => setOpen(false)}
        >
          나중에 하기
        </TextButton>
      ) : (
        <ActionButton
          size='s'
          variant='brandOutline'
          onClick={() => setOpen(true)}
        >
          모달 다시 열기
        </ActionButton>
      )}
    </Example>
  );
}

function RevertExample() {
  const [status, setStatus] = useState<'idle' | 'pending' | 'done'>('idle');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  // 누른 버튼이 사라지면 포커스가 body로 빠진다. 포커스가 있던 경우에만 바뀐 자리로 옮긴다.
  // 되돌리기 → 완료 문구, 다시 보기 → 다시 나타난 되돌리기 버튼
  useEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    if (status === 'done') noticeRef.current?.focus();
    if (status === 'idle') buttonRef.current?.focus();
  }, [status]);

  return (
    <Example title='에이전트 채팅 이전으로 되돌리기'>
      {status !== 'done' && (
        <TextButton
          ref={buttonRef}
          preset='revert'
          icon={<ReplayIcon />}
          loading={status === 'pending'}
          onClick={async () => {
            setStatus('pending');
            await wait();
            restoreFocus.current = document.activeElement === buttonRef.current;
            setStatus('done');
          }}
        >
          이전으로 되돌리기
        </TextButton>
      )}
      {/* 상태 알림 영역은 항상 두고 내용만 바꿔야 스크린 리더가 완료를 읽는다. */}
      <div role='status'>
        {status === 'done' && (
          // Figma 완료(14878:4453): 누를 수 없는 문구라 버튼 대신 표시한다.
          <p
            ref={noticeRef}
            tabIndex={-1}
            className={`${text.caption.caption1.regular} ${color.text.default} inline-flex items-center gap-[0.25rem] px-[0.25rem] py-[0.125rem] outline-none`}
          >
            <CheckIcon aria-hidden style={{ color: vars.color.icon.strong }} />
            작업 내용을 이전으로 되돌렸어요.
          </p>
        )}
      </div>
      {status === 'done' && (
        <ActionButton
          ref={replayRef}
          size='s'
          variant='ghost'
          onClick={() => {
            restoreFocus.current = document.activeElement === replayRef.current;
            setStatus('idle');
          }}
        >
          다시 보기
        </ActionButton>
      )}
    </Example>
  );
}

export function TextButtonExamples() {
  return (
    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'>
      <Example title='PC 배너 피드백 남기기'>
        <TextButton
          href='#text-button'
          icon={<ChevronRightIcon />}
          iconPosition='trailing'
        >
          피드백 남기기
        </TextButton>
      </Example>
      <LaterExample />
      <RevertExample />
    </div>
  );
}
