'use client';

import { useRef, useState } from 'react';
import { color, text, vars } from '@bud-design/tokens';
import { Toast } from '@/components/bud/Alert/Toast';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { ChatAttachmentIcon, ChatSendArrowIcon } from '@/components/bud/Icons';

const MAX_MESSAGE_LENGTH = 500;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_FILE_PATTERN = /\.(pdf|png|jpe?g|docx|pptx|txt)$/i;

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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showAnchorNotice = (message: string) => {
    setAnchorToast((prev) => ({ open: true, seq: prev.seq + 1, message }));
  };

  const canSend = input.trim().length > 0;

  return (
    <div className='flex flex-col gap-6'>
      <div
        className={`flex flex-col gap-4 rounded-xl border p-6 ${color.bg.default} ${color.border.divider}`}
      >
        <h4 className={text.body.body2.semibold}>외형 조합 (Inline)</h4>
        <div className='flex flex-col items-start gap-4'>
          <Toast placement='inline' message='공유 링크가 복사되었어요.' />
          <Toast
            placement='inline'
            showIcon
            message='입력 가능한 최대 글자수(500자)를 초과했어요.'
          />
          <Toast
            placement='inline'
            message='경험 정리 에이전트가 작업을 완료했어요!'
            action={{
              label: '확인하기',
              onClick: () => setLastAction('Inline 확인하기 클릭'),
            }}
          />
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
            에이전트 작업 완료 (6초 · 확인하기)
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
          duration={6000}
        />
      </div>

      <div
        className={`flex flex-col gap-4 rounded-xl border p-6 ${color.bg.default} ${color.border.divider}`}
      >
        <div className='flex flex-col gap-1'>
          <h4 className={text.body.body2.semibold}>
            채팅 입력창 기준 배치 (anchor · 우측 정렬 / 하단 간격 20px)
          </h4>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            주의 아이콘(ErrorIcon color=&quot;primary&quot;)과 함께 채팅 입력창
            우측 끝을 맞춰 20px 위에 3.5초 표시되며 role=&quot;alert&quot;로
            알립니다. 아래 버튼이나 입력창(500자 초과 · 파일 첨부)으로 직접
            확인할 수 있어요.
          </p>
        </div>
        <div className='flex flex-wrap gap-3'>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() =>
              showAnchorNotice('입력 가능한 최대 글자수(500자)를 초과했어요.')
            }
          >
            글자 수 초과 (3.5초)
          </ActionButton>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() =>
              showAnchorNotice(
                'PDF, PNG, JPG/JPEG, DOCX, TXT 형식만 업로드 가능해요.',
              )
            }
          >
            파일 형식 오류 (3.5초)
          </ActionButton>
          <ActionButton
            size='m'
            variant='neutralOutline'
            onClick={() =>
              showAnchorNotice('업로드 가능한 최대 용량(5MB)을 초과했어요.')
            }
          >
            용량 초과 (3.5초)
          </ActionButton>
        </div>

        <div className='flex justify-end pt-20'>
          {/* TODO: 공통 TextField(채팅 입력창) 컴포넌트가 준비되면 레거시 마크업을 교체한다. */}
          <div
            ref={composerRef}
            className={`relative w-full max-w-[22.5rem] rounded-[20px] ${color.bg.default}`}
            style={{
              boxShadow: `0 1px 4px 0 ${vars.shadowColor.chatOut}`,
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
              <input
                ref={fileInputRef}
                type='file'
                className='hidden'
                accept='.pdf,.png,.jpg,.jpeg,.docx,.pptx,.txt'
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  if (!ALLOWED_FILE_PATTERN.test(file.name)) {
                    showAnchorNotice(
                      'PDF, PNG, JPG/JPEG, DOCX, TXT 형식만 업로드 가능해요.',
                    );
                    return;
                  }
                  if (file.size > MAX_FILE_BYTES) {
                    showAnchorNotice(
                      '업로드 가능한 최대 용량(5MB)을 초과했어요.',
                    );
                    return;
                  }
                  setLastAction(`파일 첨부: ${file.name}`);
                }}
              />
            </div>
            <div
              aria-hidden
              className='pointer-events-none absolute inset-0 rounded-[20px]'
              style={{
                boxShadow: `inset 0 2px 4px 0 ${vars.shadowColor.chatInner}`,
              }}
            />
            <div className='absolute right-0 bottom-2 z-10 flex items-center'>
              <button
                type='button'
                onClick={() => fileInputRef.current?.click()}
                aria-label='파일 첨부'
                className='relative z-10 mr-2 flex size-7 shrink-0 cursor-pointer items-center justify-center'
              >
                <ChatAttachmentIcon
                  color='default'
                  aria-hidden='true'
                  focusable={false}
                  className='h-[23px] w-[20px]'
                />
              </button>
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
          key={`anchor-${anchorToast.seq}`}
          open={anchorToast.open}
          onOpenChange={(open) => setAnchorToast((prev) => ({ ...prev, open }))}
          message={anchorToast.message}
          showIcon
          placement='anchor'
          anchor={composerRef}
          duration={3500}
        />
      </div>
    </div>
  );
}
