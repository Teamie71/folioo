import { useRef, useState, type ReactNode } from 'react';
import { color, text } from '@bud-design/tokens';

import { ActionButton } from '@/components/bud/Button/ActionButton';
import { RewardCheckIcon } from '@/components/bud/Icons';
import {
  ActivityPreview,
  ActivityPreviewSection,
} from '@/components/bud/Modal/ActivityPreview';
import { TextField } from '@bud-design/ui';
import {
  BottomSheet,
  type BottomSheetHeight,
  type BottomSheetMessage,
} from '@/components/bud/Modal/BottomSheet';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import { Dialog } from '@/components/bud/Modal/Dialog';
import { Modal } from '@/components/bud/Modal/Modal';

import {
  activitySections,
  confirmGroups,
  modalGroups,
} from './modalExampleData';
import {
  KakaoConnectActions,
  ProfileExampleContent,
  TypeTraitsContent,
} from './ShowcaseDialogContent';

type OpenProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type StateInfo = {
  title: string;
  description: string;
};

function ExampleGrid({
  label,
  heading,
  children,
}: {
  label: string;
  heading?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className='flex flex-col gap-3'>
      {heading && <h4 className={text.body.body2.semibold}>{heading}</h4>}
      <ul
        role='list'
        className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3'
      >
        {children}
      </ul>
    </section>
  );
}

function ExampleCard({
  title,
  description,
  onOpen,
  children,
}: StateInfo & {
  onOpen: () => void;
  children?: ReactNode;
}) {
  return (
    <li
      className={`flex min-w-0 flex-col justify-between gap-4 rounded-xl border p-4 ${color.bg.default} ${color.border.divider}`}
    >
      <div className='flex flex-col gap-1'>
        <p className={text.body.body2.semibold}>{title}</p>
        <p
          className={`wrap-anywhere ${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {description}
        </p>
      </div>
      <ActionButton
        size='s'
        variant='brandOutline'
        className='self-end whitespace-nowrap'
        aria-label={`${title} 열기`}
        onClick={onOpen}
      >
        열기
      </ActionButton>
      {children}
    </li>
  );
}

function ModalExample({
  title,
  description,
  children,
}: StateInfo & { children: (props: OpenProps) => ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <ExampleCard
      title={title}
      description={description}
      onOpen={() => setOpen(true)}
    >
      {children({ open, onOpenChange: setOpen })}
    </ExampleCard>
  );
}

const waitForExample = () =>
  new Promise<void>((resolve) => window.setTimeout(resolve, 1600));

function DevicePreviewNote() {
  return (
    <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
      모달 크기와 배치는 브라우저 너비에 따라 바뀝니다. 모바일 규격은 768px
      미만에서 확인할 수 있어요.
    </p>
  );
}

function ModalExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <DevicePreviewNote />
      {modalGroups.map(({ title, examples }) => (
        <ExampleGrid key={title} label={`Modal · ${title}`} heading={title}>
          {examples.map(([label, modal]) => (
            <ModalExample
              key={label}
              title={label}
              description={modal.title.replaceAll('\n', ' ')}
            >
              {(props) => (
                <Modal
                  {...props}
                  {...modal}
                  showDescription={Boolean(modal.description)}
                />
              )}
            </ModalExample>
          ))}
        </ExampleGrid>
      ))}
    </div>
  );
}

function RetryConfirmModal({ open, onOpenChange }: OpenProps) {
  const [errorMessage, setErrorMessage] = useState<string>();

  return (
    <ConfirmModal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setErrorMessage(undefined);
        onOpenChange(nextOpen);
      }}
      title='첨부한 파일에서 텍스트를 추출할까요?'
      showDescription
      description='추출된 텍스트는 편집 화면에서 확인할 수 있어요.'
      confirmLabel={errorMessage ? '다시 시도' : '텍스트 추출'}
      errorMessage={errorMessage}
      lockWhilePending
      onConfirm={async () => {
        await waitForExample();
        if (errorMessage) return;

        setErrorMessage('텍스트를 추출하지 못했어요. 다시 시도해 주세요.');
        return false;
      }}
    />
  );
}

function ConfirmModalExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <DevicePreviewNote />
      {confirmGroups.map(({ title, examples }) => (
        <ExampleGrid
          key={title}
          label={`ConfirmModal · ${title}`}
          heading={title}
        >
          {examples.map(([label, confirm]) => (
            <ModalExample
              key={label}
              title={label}
              description={confirm.title.replaceAll('\n', ' ')}
            >
              {(props) => (
                <ConfirmModal
                  {...props}
                  {...confirm}
                  showDescription={Boolean(confirm.description)}
                  confirmButtonColor={confirm.confirmButtonColor ?? 'default'}
                  onConfirm={() => true}
                />
              )}
            </ModalExample>
          ))}
        </ExampleGrid>
      ))}
      <ExampleGrid label='ConfirmModal · 비동기 동작' heading='비동기 동작'>
        <ModalExample
          title='처리 중 잠금'
          description='저장을 누르면 처리 중에 확인, 취소, X가 잠겨요.'
        >
          {(props) => (
            <ConfirmModal
              {...props}
              title='변경사항을 저장할까요?'
              confirmLabel='저장'
              lockWhilePending
              onConfirm={waitForExample}
            />
          )}
        </ModalExample>
        <ModalExample
          title='실패 후 재시도'
          description='첫 시도에서 오류가 표시되고, 다시 시도하면 닫혀요.'
        >
          {(props) => <RetryConfirmModal {...props} />}
        </ModalExample>
      </ExampleGrid>
    </div>
  );
}

const profileNotes = [
  '프로젝트에서 맡은 역할을 정리해요.',
  '목표를 세운 이유를 기록해요.',
  '기획 과정에서 확인한 문제를 적어요.',
  '팀과 함께 시도한 해결책을 기록해요.',
  '협업 과정에서 얻은 의견을 정리해요.',
  '의사결정에 사용한 근거를 적어요.',
  '실행 과정에서 달라진 점을 정리해요.',
  '성과를 수치와 함께 기록해요.',
  '회고에서 발견한 개선점을 적어요.',
  '다음 프로젝트에 적용할 점을 정리해요.',
];

const profileExamples = [
  {
    variant: 'view',
    title: '프로필',
    description: '이름, 연결 계정, 약관 및 수신 동의',
  },
  {
    variant: 'editing',
    title: '이름 수정 상태',
    description: '입력 필드와 이름 저장 버튼',
  },
  {
    variant: 'kakao',
    title: '카카오 로그인 표시',
    description: '카카오 로고와 이메일',
  },
  {
    variant: 'naver',
    title: '네이버 로그인 표시',
    description: '네이버 로고와 이메일',
  },
] as const;

const kakaoExamples = [
  { title: '카카오 연동 · 기본 안내', prefix: '' },
  { title: '카카오 연동 · 계정 연결 필요', prefix: '카카오 계정을 연결해서 ' },
];

function DialogExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <DevicePreviewNote />
      <ExampleGrid label='Dialog 상태'>
        {profileExamples.map(({ variant, title, description }) => (
          <ModalExample key={variant} title={title} description={description}>
            {(props) => (
              <Dialog {...props} layout='profile' title='프로필'>
                <ProfileExampleContent variant={variant} />
              </Dialog>
            )}
          </ModalExample>
        ))}
        {['PC', '모바일'].map((device) => (
          <ModalExample
            key={device}
            title={`전체 유형별 특성 · ${device}`}
            description='현장형부터 체계형까지 여섯 가지 유형을 표시해요.'
          >
            {(props) => (
              <Dialog {...props} layout='type-traits' title='전체 유형별 특성'>
                <TypeTraitsContent />
              </Dialog>
            )}
          </ModalExample>
        ))}
        <ModalExample
          title='유형 항목 · 현장형'
          description='유형명과 설명으로 구성된 개별 항목이에요.'
        >
          {(props) => (
            <Dialog {...props} layout='type-traits' title='전체 유형별 특성'>
              <TypeTraitsContent sampleOnly />
            </Dialog>
          )}
        </ModalExample>
        <ModalExample
          title='피드백 제출 완료'
          description='완료 배지와 제출 안내를 표시해요.'
        >
          {(props) => (
            <Dialog
              {...props}
              layout='feedback-submitted'
              title='피드백 제출 완료!'
              icon={<RewardCheckIcon className='size-15' />}
            >
              <p>
                소중한 의견을 남겨주셔서 감사합니다.
                <br />
                보내주신 의견을 바탕으로 더 나은 Folioo를 만들어 나가겠습니다.
              </p>
              <p className='mt-7'>Folioo가 당신의 커리어를 응원해요!</p>
            </Dialog>
          )}
        </ModalExample>
        {kakaoExamples.map(({ title, prefix }) => (
          <ModalExample
            key={title}
            title={title}
            description='카카오톡에서 정리하기와 나중에 하기 버튼을 표시해요.'
          >
            {(props) => (
              <Dialog
                {...props}
                layout='kakao-connect'
                title='카카오톡에서 더 편하게 경험을 정리해 보세요.'
                footer={
                  <KakaoConnectActions
                    onClose={() => props.onOpenChange(false)}
                  />
                }
              >
                <p>
                  {prefix}Folioo 채널로 경험 내용을 보내주시면,
                  <br />
                  AI 에이전트가 분석하여 정리해 드려요.
                </p>
              </Dialog>
            )}
          </ModalExample>
        ))}
        <ModalExample
          title='긴 프로필'
          description='일반 높이에서는 본문만 스크롤돼요. 뷰포트 높이를 320px로 줄이면 패널 전체를 스크롤해 저장 버튼까지 확인할 수 있어요.'
        >
          {(props) => (
            <Dialog
              {...props}
              layout='profile'
              title='프로필 스크롤 예제'
              description={profileNotes.join('\n')}
              footer={
                <ActionButton
                  size='m'
                  width='fill'
                  onClick={() => props.onOpenChange(false)}
                >
                  저장
                </ActionButton>
              }
            >
              <ol className='list-decimal space-y-3 ps-5'>
                {Array.from({ length: 30 }, (_, index) => (
                  <li key={index}>
                    프로젝트 {index + 1} ·{' '}
                    {profileNotes[index % profileNotes.length]}
                  </li>
                ))}
              </ol>
            </Dialog>
          )}
        </ModalExample>
      </ExampleGrid>
    </div>
  );
}

const initialMessages: readonly BottomSheetMessage[] = [
  { id: 'sample', sender: 'user', text: '말풍선 좌우 패딩은 12px이에요.' },
  { id: 'answer', sender: 'assistant', text: '답변'.repeat(63) },
];

const agentExamples = [
  {
    content: 'preparing',
    height: 'initial',
    title: '에이전트 준비 중 · 기본 높이',
  },
  {
    content: 'preparing',
    height: 'expanded',
    title: '에이전트 준비 중 · 확장 높이',
  },
  { content: 'chat', height: 'initial', title: '에이전트 채팅 · 기본 높이' },
  { content: 'chat', height: 'expanded', title: '에이전트 채팅 · 확장 높이' },
] as const;

function AgentSheetExample({
  open,
  onOpenChange,
  content,
  initialHeight,
}: OpenProps & {
  content: 'preparing' | 'chat';
  initialHeight: BottomSheetHeight;
}) {
  const [height, setHeight] = useState(initialHeight);
  const [messages, setMessages] = useState(initialMessages);
  const attachment = useRef<HTMLInputElement>(null);

  function addMessage(message: string) {
    setMessages((current) => [
      ...current,
      { id: `message-${current.length}`, sender: 'user', text: message },
    ]);
  }

  const sheetProps = {
    open,
    variant: 'agent' as const,
    height,
    onHeightChange: setHeight,
    onOpenChange(nextOpen: boolean) {
      if (!nextOpen) {
        setHeight(initialHeight);
        setMessages(initialMessages);
      }
      onOpenChange(nextOpen);
    },
  };

  if (content === 'preparing') {
    return (
      <BottomSheet {...sheetProps} content={content} feedbackHref='/feedback' />
    );
  }

  return (
    <>
      <input
        ref={attachment}
        type='file'
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) addMessage(file.name);
          event.target.value = '';
        }}
      />
      <BottomSheet
        {...sheetProps}
        content={content}
        messages={messages}
        composer={
          <TextField
            appearance='agent'
            layout='sheet'
            onSend={({ text }) => addMessage(text)}
            filePicker={{ onClick: () => attachment.current?.click() }}
          />
        }
      />
    </>
  );
}

const rewardExamples = [
  { title: '시트 핸들 · X 표시', showCloseButton: true },
  { title: '시트 핸들 · X 숨김', showCloseButton: false },
  { title: '보상 시트 · 기본' },
  { title: '가입 환영', isWelcome: true },
  { title: '이벤트 보상' },
];

function BottomSheetExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        모바일 너비에서 시트의 Figma 배치를 확인할 수 있어요.
      </p>
      <ExampleGrid label='BottomSheet · 핸들과 보상' heading='핸들과 보상'>
        {rewardExamples.map(({ title, showCloseButton, isWelcome }) => (
          <ModalExample
            key={title}
            title={title}
            description={
              showCloseButton === false
                ? '손잡이를 아래로 드래그하거나 확인 버튼으로 닫아요.'
                : '보상 내용과 유효기간, 하단 버튼을 표시해요.'
            }
          >
            {(props) => (
              <BottomSheet
                {...props}
                variant='reward'
                showCloseButton={showCloseButton}
                title={
                  isWelcome
                    ? '환영합니다!\n가입 선물을 드려요.'
                    : '{이벤트명}\n보상 지급 완료'
                }
                message={
                  (isWelcome
                    ? '경험 정리 1회권 + 포트폴리오 첨삭 1회권'
                    : '{보상}') +
                  '이 지급되었어요.\nFolioo와 함께 경험을 강력한 서류로 만들어보세요.'
                }
                validityMessage='지급된 이용권은 6개월 간 사용 가능해요.'
                label={isWelcome ? '경험 정리하기' : '확인'}
              />
            )}
          </ModalExample>
        ))}
      </ExampleGrid>
      <ExampleGrid label='BottomSheet · AI 에이전트' heading='AI 에이전트'>
        {agentExamples.map(({ title, content, height }) => (
          <ModalExample
            key={title}
            title={title}
            description={`${height === 'initial' ? '52vh' : '90vh'}로 열려요. 손잡이를 드래그해 높이를 바꿀 수 있어요.`}
          >
            {(props) => (
              <AgentSheetExample
                {...props}
                content={content}
                initialHeight={height}
              />
            )}
          </ModalExample>
        ))}
      </ExampleGrid>
    </div>
  );
}

const activities = [
  { title: '새로운 활동 2', position: '첫 번째 활동 · 다음 버튼' },
  { title: '새로운 활동 1', position: '가운데 활동 · 이전·다음 버튼' },
  { title: '새로운 활동 3', position: '마지막 활동 · 이전 버튼' },
  { title: '새로운 활동 1', position: '섹션 블록 · 상세정보' },
];
const sectionExampleIndex = activities.length - 1;

function ActivityPreviewExamples() {
  const [open, setOpen] = useState(false);
  const [activityIndex, setActivityIndex] = useState(0);
  const activity = activities[activityIndex];
  const isSectionExample = activityIndex === sectionExampleIndex;
  const sections = isSectionExample
    ? activitySections.slice(0, 1)
    : activitySections;

  return (
    <div
      className={`relative isolate grid min-h-[31rem] content-center gap-4 rounded-lg border p-3 sm:min-h-[48rem] sm:p-6 ${color.bg.default} ${color.border.divider}`}
    >
      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        경험 맵 예제 · 이전·다음 버튼이나 좌우 방향키로 활동을 넘겨 보세요.
      </p>
      <ExampleGrid label='ActivityPreview 상태'>
        {activities.map(({ title, position }, index) => (
          <ExampleCard
            key={position}
            title={position}
            description={title}
            onOpen={() => {
              setActivityIndex(index);
              setOpen(true);
            }}
          />
        ))}
      </ExampleGrid>
      <div
        className={`absolute inset-0 lg:-start-[15rem] ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
        <ActivityPreview
          open={open}
          onOpenChange={setOpen}
          title={activity.title}
          onPrevious={
            !isSectionExample && activityIndex > 0
              ? () => setActivityIndex(activityIndex - 1)
              : undefined
          }
          onNext={
            activityIndex < sectionExampleIndex - 1
              ? () => setActivityIndex(activityIndex + 1)
              : undefined
          }
        >
          {sections.map(({ title, lines }) => (
            <ActivityPreviewSection
              key={title}
              title={title}
              items={lines.map((line) => ({ id: line, text: line }))}
            />
          ))}
        </ActivityPreview>
      </div>
    </div>
  );
}

export const modalShowcaseItems = [
  {
    id: 'modal',
    label: 'Modal',
    figmaNode: '14526-524',
    Examples: ModalExamples,
  },
  {
    id: 'confirm-modal',
    label: 'ConfirmModal',
    figmaNode: '14526-525',
    Examples: ConfirmModalExamples,
  },
  {
    id: 'dialog',
    label: 'Dialog',
    figmaNode: '14526-526',
    Examples: DialogExamples,
  },
  {
    id: 'bottom-sheet',
    label: 'BottomSheet',
    figmaNode: '14526-527',
    Examples: BottomSheetExamples,
  },
  {
    id: 'activity-preview',
    label: 'ActivityPreview',
    figmaNode: '14526-528',
    Examples: ActivityPreviewExamples,
  },
];
