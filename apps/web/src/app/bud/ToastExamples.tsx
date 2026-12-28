'use client';

import { useRef, useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { Toast } from '@/components/bud/Alert/Toast';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { FilePicker } from '@/components/bud/Files/FilePicker';
import { ChatSendArrowIcon } from '@/components/bud/Icons';
import { agentFileErrors, agentFilePolicy } from './fileExamplePolicies';

const MAX_MESSAGE_LENGTH = 500;

export function ToastExamples() {
  const [copyToast, setCopyToast] = useState<{ open: boolean; seq: number }>({
    open: false,
    seq: 0,
  });
  const [completeToast, setCompleteToast] = useState<{
    open: boolean;
    seq: number;
  }>({ open: false, seq: 0 });
  const [anchorToast, setAnchorToast] = useState<{
    open: boolean;
    seq: number;
    message: string;
  }>({
    open: false,
    seq: 0,
    message: '입력 가능한 최대 글자수(500자)를 초과했어요.',
  });
  const [input, setInput] = useState('');
  const [lastAction, setLastAction] = useState<string>('없음');
  const composerRef = useRef<HTMLDivElement>(null);

  const showAnchorNotice = (message: string) => {
    setAnchorToast((prev) => ({ open: true, seq: prev.seq + 1, message }));
  };

  const canSend = input.trim().length > 0;

  return (
    <div className='flex flex-col gap-6'>
      <div
        className={`flex flex-col gap-5 rounded-xl border p-6 ${color.bg.default} ${color.border.divider}`}
      >
        <div className='flex flex-col gap-3'>
          <h4 className={text.body.body2.semibold}>
            Floating · 플로팅 토스트 (Inline · 기본)
          </h4>
          <div className='flex flex-col items-start gap-4'>
            <Toast placement='inline' message='공유 링크가 복사되었어요.' />
            <Toast
              placement='inline'
              showIcon
              message='AI 에이전트가 작업 중인 활동은 편집할 수 없어요.'
            />
            <Toast
              placement='inline'
              message='{활동명} 에이전트가 작업을 완료했어요.'
              action={{
                label: '확인하기',
                onClick: () => setLastAction('Floating 완료 확인하기 클릭'),
              }}
            />
            <Toast
              placement='inline'
              message='{활동명} 에이전트가 경험 선택을 기다리고 있어요.'
              action={{
                label: '확인하기',
                onClick: () =>
                  setLastAction('Floating 경험 선택 확인하기 클릭'),
              }}
            />
          </div>
        </div>
        <div
          className={`flex flex-col gap-3 border-t pt-5 ${color.border.divider}`}
        >
          <h4 className={text.body.body2.semibold}>
            Agent · 에이전트용 토스트 (Inline · 360px)
          </h4>
          <div className='flex flex-col items-start gap-4'>
            <Toast
              appearance='agent'
              placement='inline'
              showIcon
              message='첨부할 수 없는 파일 형식이에요.'
            />
            <Toast
              appearance='agent'
              placement='inline'
              showIcon
              message='파일은 한 번에 최대 5개까지만 첨부할 수 있어요.'
            />
            <Toast
              appearance='agent'
              placement='inline'
              showIcon
              message='파일당 최대 100MB까지 첨부할 수 있어요.'
            />
            <Toast
              appearance='agent'
              placement='inline'
              showIcon
              message={
                '{작업} 중 문제가 발생했어요.\n잠시 후 다시 시도해 주세요.'
              }
            />
          </div>
        </div>
        <p
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          마지막 액션: {lastAction}
        </p>
      </div>

      <div
        className={`flex flex-col gap-4 rounded-xl border p-6 ${color.bg.default} ${color.border.divider}`}
      >
        <div className='flex flex-col gap-1'>
          <h4 className={text.body.body2.semibold}>
            우하단 고정 배치 (bottomRight · 우 20px / 하 24px)
          </h4>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            나타날 때는 아래에서 위로 페이드인, 사라질 때는 오른쪽으로
            페이드아웃 됩니다. 액션이 있는 토스트는 호버·포커스 중 자동 닫힘이
            멈추고, 탭 포커스 복귀 시 타이머를 다시 셉니다.
          </p>
        </div>
        <div className='flex flex-wrap gap-3'>
          <ActionButton
            size='m'
            variant='brandOutline'
            onClick={() => {
              setCompleteToast((prev) => ({ ...prev, open: false }));
              setCopyToast((prev) => ({ open: true, seq: prev.seq + 1 }));
            }}
          >
            공유 알림 (2초)
          </ActionButton>
          <ActionButton
            size='m'
            variant='primary'
            onClick={() => {
              setCopyToast((prev) => ({ ...prev, open: false }));
              setCompleteToast((prev) => ({ open: true, seq: prev.seq + 1 }));
            }}
          >
            에이전트 작업 완료 (2초 · 확인하기)
          </ActionButton>
        </div>
        <Toast
          key={`copy-${copyToast.seq}`}
          open={copyToast.open}
          onOpenChange={(open) => setCopyToast((prev) => ({ ...prev, open }))}
          message='공유 링크가 복사되었어요.'
          duration={2000}
        />
        <Toast
          key={`complete-${completeToast.seq}`}
          open={completeToast.open}
          onOpenChange={(open) =>
            setCompleteToast((prev) => ({ ...prev, open }))
          }
          message='경험 정리 에이전트가 작업을 완료했어요!'
          action={{
            label: '확인하기',
            onClick: () => {
              setLastAction('작업 완료 토스트 확인하기 클릭');
              setCompleteToast((prev) => ({ ...prev, open: false }));
            },
          }}
          duration={2000}
        />
      </div>

      <div
        className={`flex flex-col gap-4 rounded-xl border p-6 ${color.bg.default} ${color.border.divider}`}
      >
        <div className='flex flex-col gap-1'>
          <h4 className={text.body.body2.semibold}>
            채팅 입력창 기준 배치 (Agent · anchor · 입력창 폭 360px / 위 20px)
          </h4>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            appearance=&quot;agent&quot;로 입력창 폭(max 360px)에 맞춰 20px 위에
            2초 표시되며 role=&quot;alert&quot;로 알립니다. 아래 버튼이나
            입력창으로 직접 확인할 수 있어요.
          </p>
        </div>
        <div className='flex flex-wrap gap-3'>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() => showAnchorNotice('첨부할 수 없는 파일 형식이에요.')}
          >
            파일 형식 오류 (2초)
          </ActionButton>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() =>
              showAnchorNotice(
                '파일은 한 번에 최대 5개까지만 첨부할 수 있어요.',
              )
            }
          >
            최대 5개 초과 (2초)
          </ActionButton>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() =>
              showAnchorNotice('파일당 최대 100MB까지 첨부할 수 있어요.')
            }
          >
            100MB 초과 (2초)
          </ActionButton>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() =>
              showAnchorNotice(
                '{작업} 중 문제가 발생했어요.\n잠시 후 다시 시도해 주세요.',
              )
            }
          >
            작업 중 오류 (2줄 · 2초)
          </ActionButton>
        </div>

        <div className='flex justify-end pt-20'>
          {/* TODO: 공통 TextField(채팅 입력창) 컴포넌트가 준비되면 레거시 마크업을 교체한다. */}
          <div
            ref={composerRef}
            className={`relative w-full max-w-[22.5rem] ${radius['2xl']} ${color.bg.default}`}
            style={{
              boxShadow: `0 1px 4px 0 ${vars.shadowColor.default}`,
            }}
          >
            <div className='relative flex min-h-12 w-full items-center pr-20'>
              <div className='relative z-10 min-w-0 flex-1 overflow-hidden pr-2 pl-4'>
                <textarea
                  rows={1}
                  value={input}
                  aria-label='에이전트 채팅 입력'
                  placeholder='내용 또는 파일을 추가해 주세요.'
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    if (nextValue.length > MAX_MESSAGE_LENGTH) {
                      showAnchorNotice(
                        '입력 가능한 최대 글자수(500자)를 초과했어요.',
                      );
                      return;
                    }
                    setInput(nextValue);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      if (!canSend) return;
                      setLastAction(`채팅 전송: ${input.trim()}`);
                      setInput('');
                    }
                  }}
                  className={`block min-h-[22px] w-full resize-none overflow-hidden bg-transparent py-[13px] outline-none ${text.body.body2.regular} ${color.text.default} placeholder:text-[color:var(--bud-color-text-placeholder)]`}
                />
              </div>
            </div>
            <div
              aria-hidden
              className='pointer-events-none absolute inset-0 rounded-[inherit]'
              style={{
                boxShadow: `inset 0 2px 4px 0 ${vars.shadowColor.chatInner}`,
              }}
            />
            <div className='absolute right-0 bottom-2 z-10 flex items-center gap-2'>
              <FilePicker
                appearance='Icon'
                policy={agentFilePolicy}
                onFilesSelect={([file]) =>
                  setLastAction('파일 첨부 · ' + file.name)
                }
                onValidationError={(error) =>
                  showAnchorNotice(agentFileErrors[error])
                }
              />
              <button
                type='button'
                disabled={!canSend}
                onClick={() => {
                  if (!canSend) return;
                  setLastAction(`채팅 전송: ${input.trim()}`);
                  setInput('');
                }}
                aria-label='전송'
                className={`relative z-10 mr-3 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed ${canSend ? color.bg.primary : color.bg.unactive}`}
              >
                <ChatSendArrowIcon
                  color='inverse'
                  aria-hidden='true'
                  focusable={false}
                  className='h-[17px] w-[14px]'
                />
              </button>
            </div>
          </div>
        </div>

        <Toast
          appearance='agent'
          key={`anchor-${anchorToast.seq}`}
          open={anchorToast.open}
          onOpenChange={(open) => setAnchorToast((prev) => ({ ...prev, open }))}
          message={anchorToast.message}
          showIcon
          placement='anchor'
          anchor={composerRef}
          duration={2000}
        />
      </div>
    </div>
  );
}
