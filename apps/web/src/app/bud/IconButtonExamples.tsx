import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  ChatSendArrowIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  ExperienceListIcon,
  RedoIcon,
  SidebarPanelIcon,
  UndoIcon,
} from '@/components/bud/Icons';
import { color, text } from '@bud-design/tokens';
import { ActionButton, ActivityPreview, ConfirmModal } from '@bud-design/ui';
import { IconButton } from '@/components/bud/Button/IconButton';
import * as styles from './IconButtonExamples.css';

const activities = ['프로젝트 기획', '디자인 검토', '사용성 테스트'];

function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col gap-3 rounded-lg border p-4 ${color.bg.default} ${color.border.divider}`}
    >
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
    </section>
  );
}

function CopyExample() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <Example title='응답 복사 (S · Transparent · Muted · Hover tone Strong)'>
      <div className='flex items-center gap-2'>
        <IconButton
          size='s'
          tone='muted'
          hoverTone='strong'
          icon={copied ? <CheckIcon /> : <CopyIcon />}
          aria-label={copied ? '복사 완료' : '복사'}
          onClick={() => {
            setCopied(true);
            if (timerRef.current !== null)
              window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => setCopied(false), 2000);
          }}
        />
        <output
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {copied
            ? '복사됨 (2초 후 복귀)'
            : '클릭 시 체크 표시(2초) · Hover 시 icon/strong'}
        </output>
      </div>
    </Example>
  );
}

function PdfRemoveExample() {
  const [attached, setAttached] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <Example title='PDF 파일 제거'>
      {attached ? (
        <div className={styles.pdf}>
          <span className={text.caption.caption1.regular}>포트폴리오.pdf</span>
          <IconButton
            icon={<CloseIcon />}
            size='s'
            surface='filled'
            className={styles.pdfRemove}
            aria-label='파일 삭제'
            onClick={() => setConfirmOpen(true)}
          />
        </div>
      ) : (
        <ActionButton
          size='s'
          variant='brandOutline'
          onClick={() => setAttached(true)}
        >
          PDF 다시 첨부
        </ActionButton>
      )}
      <ConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title='이 파일을 삭제할까요?'
        confirmLabel='파일 삭제'
        onConfirm={() => setAttached(false)}
      />
    </Example>
  );
}

function HistoryExample() {
  const [step, setStep] = useState(1);

  return (
    <Example title='Undo · Redo'>
      <div className='flex items-center gap-2'>
        <IconButton
          preset='compactOutline'
          icon={<UndoIcon />}
          aria-label='실행 취소'
          disabled={step === 0}
          onClick={() => setStep(0)}
        />
        <IconButton
          preset='compactOutline'
          icon={<RedoIcon />}
          aria-label='다시 실행'
          disabled={step === 1}
          onClick={() => setStep(1)}
        />
        <output className={text.caption.caption1.regular}>
          {step === 1 ? '활동 추가됨' : '추가 전으로 되돌림'}
        </output>
      </div>
    </Example>
  );
}

function SidebarExample({ list = false }: { list?: boolean }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const label = list ? '경험 목록' : '사이드바';

  return (
    <Example title={list ? '경험 목록 사이드바' : '앱 사이드바'}>
      <div className='flex items-center gap-2'>
        <IconButton
          size='m'
          icon={list ? <ExperienceListIcon /> : <SidebarPanelIcon />}
          aria-label={`${label} ${open ? '닫기' : '열기'}`}
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((previous) => !previous)}
        />
        <span
          id={contentId}
          className={text.caption.caption1.regular}
          hidden={!open}
        >
          {list ? '나의 경험' : '주요 메뉴'}
        </span>
      </div>
    </Example>
  );
}

function SendExample() {
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState('');

  return (
    <Example title='에이전트 전송'>
      <form
        className='flex items-center gap-2'
        onSubmit={(event) => {
          event.preventDefault();
          const message = draft.trim();
          if (!message) return;
          setSent(message);
          setDraft('');
        }}
      >
        <input
          className={`min-w-0 flex-1 p-2 ${color.bg.default} ${text.body.body2.regular}`}
          aria-label='에이전트 메시지'
          placeholder='메시지 입력'
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <IconButton
          type='submit'
          preset='send'
          icon={<ChatSendArrowIcon />}
          aria-label='전송'
          disabled={!draft.trim()}
        />
      </form>
      {sent && (
        <output className={text.caption.caption1.regular}>
          전송됨 · {sent}
        </output>
      )}
    </Example>
  );
}

export function IconButtonExamples() {
  const [modalOpen, setModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activity, setActivity] = useState(0);

  return (
    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'>
      <Example title='모달 닫기'>
        <div className='flex items-center gap-2'>
          <ActionButton
            size='s'
            variant='brandOutline'
            onClick={() => setModalOpen(true)}
          >
            모달 열기
          </ActionButton>
        </div>
        <ConfirmModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          title='모달 닫기 예시'
          confirmLabel='확인'
          onConfirm={() => undefined}
        />
      </Example>
      <CopyExample />
      <PdfRemoveExample />
      <HistoryExample />
      <SidebarExample />
      <SidebarExample list />
      <Example title='맵 미리보기 이전 · 다음'>
        <div className='flex items-center'>
          <ActionButton
            size='s'
            variant='brandOutline'
            onClick={() => {
              setActivity(0);
              setPreviewOpen(true);
            }}
          >
            활동 미리보기
          </ActionButton>
        </div>
        <div className={previewOpen ? 'fixed inset-0 z-30' : undefined}>
          <ActivityPreview
            open={previewOpen}
            onOpenChange={setPreviewOpen}
            title={activities[activity]}
            onPrevious={
              activity > 0 ? () => setActivity(activity - 1) : undefined
            }
            onNext={
              activity < activities.length - 1
                ? () => setActivity(activity + 1)
                : undefined
            }
          >
            <p className={text.body.body2.regular}>
              {activity + 1} / {activities.length}
            </p>
          </ActivityPreview>
        </div>
      </Example>
      <SendExample />
    </div>
  );
}
