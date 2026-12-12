import { useState, type ReactNode } from 'react';
import { color, text } from '@bud-design/tokens';

import { ActionButton } from '@/components/bud/Button/ActionButton';
import { KakaoIcon, RewardCheckIcon } from '@/components/bud/Icons';
import {
  ActivityPreview,
  ActivityPreviewSection,
} from '@/components/bud/Modal/ActivityPreview';
import {
  BottomSheet,
  type BottomSheetMessage,
} from '@/components/bud/Modal/BottomSheet';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';
import { Dialog, type DialogProps } from '@/components/bud/Modal/Dialog';
import { Modal } from '@/components/bud/Modal/Modal';

type OpenProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type StateInfo = {
  title: string;
  description: string;
};

function StateTable({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-lg border ${color.bg.default} ${color.border.divider}`}
    >
      <table aria-label={label} className='w-full border-collapse text-left'>
        <thead>
          <tr
            className={`border-b ${color.border.divider} ${text.caption.caption1.semibold} ${color.text.secondary}`}
          >
            <th scope='col' className='px-3 py-2 sm:px-4'>
              상태
            </th>
            <th scope='col' className='px-3 py-2 text-right sm:px-4'>
              동작
            </th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function StateRow({
  title,
  description,
  onOpen,
  children,
}: StateInfo & {
  onOpen: () => void;
  children?: ReactNode;
}) {
  return (
    <tr className={`border-b last:border-b-0 ${color.border.divider}`}>
      <th scope='row' className='px-3 py-3 sm:px-4'>
        <span className={`block ${text.body.body2.semibold}`}>{title}</span>
        <span
          className={`mt-1 block ${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {description}
        </span>
      </th>
      <td className='px-3 py-3 text-right sm:px-4'>
        <ActionButton
          size='s'
          variant='brandOutline'
          className='whitespace-nowrap'
          aria-label={`${title} 열기`}
          onClick={onOpen}
        >
          열기
        </ActionButton>
        {children}
      </td>
    </tr>
  );
}

function ModalExample({
  title,
  description,
  children,
}: StateInfo & { children: (props: OpenProps) => ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <StateRow
      title={title}
      description={description}
      onOpen={() => setOpen(true)}
    >
      {children({ open, onOpenChange: setOpen })}
    </StateRow>
  );
}

const waitForExample = () =>
  new Promise<void>((resolve) => window.setTimeout(resolve, 1600));

function ModalExamples() {
  return (
    <StateTable label='Modal 상태'>
      <ModalExample
        title='제목만'
        description='PC에서는 X로 닫고, 모바일에서는 배경을 탭해 닫아요.'
      >
        {(props) => <Modal {...props} title='활동을 저장했어요.' />}
      </ModalExample>
      <ModalExample
        title='설명 포함'
        description='제목 아래에 보조 설명을 표시해요.'
      >
        {(props) => (
          <Modal
            {...props}
            title={'활동을 저장했어요.\n이어서 내용을 정리해 보세요.'}
            showDescription
            description='저장한 활동은 경험 정리에서 다시 확인할 수 있어요.'
          />
        )}
      </ModalExample>
      <ModalExample title='자동 닫기' description='열린 뒤 1초 후 닫혀요.'>
        {(props) => (
          <Modal {...props} title='링크를 복사했어요.' dismiss='auto' />
        )}
      </ModalExample>
    </StateTable>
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
    <StateTable label='ConfirmModal 상태'>
      <ModalExample
        title='기본 확인'
        description='취소하거나 확인해 닫을 수 있어요.'
      >
        {(props) => (
          <ConfirmModal
            {...props}
            title='이 활동을 삭제할까요?'
            confirmLabel='삭제'
            confirmButtonColor='default'
            onConfirm={() => true}
          />
        )}
      </ModalExample>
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
    </StateTable>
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

const dialogExamples: (StateInfo & {
  dialog: Omit<DialogProps, keyof OpenProps | 'footer'>;
})[] = [
  {
    title: '내 프로필',
    description: '프로필 정보와 하단 액션을 표시해요.',
    dialog: {
      layout: 'profile',
      title: '내 프로필',
      children: <p>직무와 주요 프로젝트 경험을 확인해 보세요.</p>,
    },
  },
  {
    title: '유형 특성',
    description: '추천 직무의 핵심 특징을 목록으로 표시해요.',
    dialog: {
      layout: 'type-traits',
      title: '유형 특성',
      children: (
        <ul className='list-disc space-y-2 ps-5'>
          <li>사용자 문제를 정의하고 우선순위를 정해요.</li>
          <li>가설을 실험하고 결과를 공유해요.</li>
          <li>여러 직군과 협업해 제품을 개선해요.</li>
        </ul>
      ),
    },
  },
  {
    title: '피드백 접수',
    description: '피드백을 제출한 뒤 완료 안내를 표시해요.',
    dialog: {
      layout: 'feedback-submitted',
      title: '피드백이 접수되었어요.',
      description: '보내주신 의견을 소중히 반영할게요.',
      icon: <RewardCheckIcon className='size-12' />,
    },
  },
  {
    title: '카카오톡 연동',
    description: '카카오 채널 연동 안내와 확인 액션을 표시해요.',
    dialog: {
      layout: 'kakao-connect',
      title: '카카오톡 채널을 연동할까요?',
      description: '카카오톡으로 Folioo의 알림을 받을 수 있어요.',
      icon: <KakaoIcon className='size-10' />,
    },
  },
];

function DialogExamples() {
  return (
    <StateTable label='Dialog 상태'>
      {dialogExamples.map(({ title, description, dialog }) => (
        <ModalExample
          key={dialog.layout}
          title={title}
          description={description}
        >
          {(props) => (
            <Dialog
              {...props}
              {...dialog}
              footer={
                <ActionButton
                  width='fill'
                  onClick={() => props.onOpenChange(false)}
                >
                  확인
                </ActionButton>
              }
            />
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
    </StateTable>
  );
}

const initialMessages: readonly BottomSheetMessage[] = [
  { id: 'intro', sender: 'assistant', text: '어떤 경험을 정리하고 싶으세요?' },
  {
    id: 'sample',
    sender: 'user',
    text: '팀 프로젝트에서 진행한 사용자 인터뷰를 정리하고 싶어요.',
  },
  {
    id: 'answer',
    sender: 'assistant',
    text: '인터뷰에서 맡은 역할과 발견한 점을 적어 주세요.',
  },
];

function AgentChatExample({ open, onOpenChange }: OpenProps) {
  const [messages, setMessages] = useState(initialMessages);

  return (
    <BottomSheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setMessages(initialMessages);
        onOpenChange(nextOpen);
      }}
      variant='agent'
      content='chat'
      messages={messages}
      onSendMessage={(message) =>
        setMessages((current) => [
          ...current,
          { id: `message-${current.length}`, sender: 'user', text: message },
        ])
      }
    />
  );
}

function BottomSheetExamples() {
  return (
    <StateTable label='BottomSheet 상태'>
      <ModalExample
        title='보상'
        description='보상 내용과 유효기간을 표시해요. 확인 버튼을 누르면 닫혀요.'
      >
        {(props) => (
          <BottomSheet
            {...props}
            variant='reward'
            title='보상 지급 완료'
            message='포트폴리오 첨삭 이용권이 지급되었어요.'
            validityMessage='지급된 이용권은 6개월간 사용할 수 있어요.'
          />
        )}
      </ModalExample>
      <ModalExample
        title='에이전트 준비 중'
        description='손잡이를 위로 드래그하면 펼쳐져요. 아래로 드래그하면 기본 높이로 줄고, 한 번 더 내리면 닫혀요.'
      >
        {(props) => (
          <BottomSheet {...props} variant='agent' feedbackHref='/feedback' />
        )}
      </ModalExample>
      <ModalExample
        title='에이전트 채팅'
        description='메시지를 입력해 목록에 추가하고, 손잡이를 드래그해 시트 높이를 바꿀 수 있어요.'
      >
        {(props) => <AgentChatExample {...props} />}
      </ModalExample>
    </StateTable>
  );
}

const activities = [
  { title: '프로젝트 기획', position: '첫 번째 활동' },
  { title: '사용자 인터뷰', position: '가운데 활동' },
  { title: '사용성 테스트', position: '마지막 활동' },
];

function ActivityPreviewExamples() {
  const [open, setOpen] = useState(false);
  const [activityIndex, setActivityIndex] = useState(0);
  const activity = activities[activityIndex];

  return (
    <div
      className={`relative isolate grid min-h-[31rem] content-center gap-4 rounded-lg border p-3 sm:min-h-[42rem] sm:p-6 ${color.bg.default} ${color.border.divider}`}
    >
      <p className={`${text.caption.caption1.regular} ${color.text.secondary}`}>
        경험 맵 예제 · 이전·다음 버튼이나 좌우 방향키로 활동을 넘겨 보세요.
      </p>
      <StateTable label='ActivityPreview 상태'>
        {activities.map(({ title, position }, index) => (
          <StateRow
            key={title}
            title={position}
            description={title}
            onOpen={() => {
              setActivityIndex(index);
              setOpen(true);
            }}
          />
        ))}
      </StateTable>
      <ActivityPreview
        open={open}
        onOpenChange={setOpen}
        title={activity.title}
        onPrevious={
          activityIndex > 0
            ? () => setActivityIndex(activityIndex - 1)
            : undefined
        }
        onNext={
          activityIndex < activities.length - 1
            ? () => setActivityIndex(activityIndex + 1)
            : undefined
        }
      >
        <ActivityPreviewSection
          title='활동 상세'
          items={Array.from({ length: 22 }, (_, index) => ({
            id: `${activityIndex}-${index}`,
            text: `${activity.title} ${index + 1} · ${profileNotes[index % profileNotes.length]}`,
          }))}
        />
      </ActivityPreview>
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
    figmaNode: '14505-5249',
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
