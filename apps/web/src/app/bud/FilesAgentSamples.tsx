'use client';

import { color, text, vars } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import * as styles from './FilesAgentSamples.css';

const promptGroups = [
  {
    kind: 'text',
    label: '채팅에 나의 경험 입력하기',
    prompts: [
      '고객 문의 200건을 살펴보니 비슷한 질문이 많아서 안내 문구를 바꿨고, 반복 문의가 30% 줄었어.',
      '팀원마다 자료 정리 방식이 달라서 보기 힘들었어. 그래서 공용 템플릿을 만들었더니, 쓰기도 편하고 보기도 편했어.',
    ],
  },
  {
    kind: 'file',
    label: '파일로 나의 경험 업로드하기',
    prompts: [
      '이 자기소개서에서 사용한 소재를 경험으로 정리해줘.',
      '이 회의록을 바탕으로 문제 해결 경험을 정리해줘.',
    ],
  },
] as const;

export function AgentPromptExamples({
  className = 'max-w-[22.5rem] gap-2',
  headingLevel = 4,
  cardPreview = false,
  onSelect,
}: {
  className?: string;
  headingLevel?: 4 | 5 | 6;
  cardPreview?: boolean;
  onSelect?: (prompt: string, kind: 'text' | 'file') => void;
}) {
  const Heading = `h${headingLevel}` as const;

  const headingClass = cardPreview
    ? styles.promptHeading
    : 'flex items-center gap-[0.4375rem]';
  const itemsClass = cardPreview
    ? styles.promptItems
    : `ms-1 grid gap-2 border-s ps-[0.4375rem] ${color.border.divider}`;
  const buttonClass = cardPreview
    ? styles.promptButton
    : styles.inlinePromptButton;

  return (
    <div className={`grid w-full ${className}`}>
      {promptGroups.map(({ kind, label, prompts }) => (
        <div
          key={kind}
          className={`grid min-w-0 ${cardPreview ? 'gap-px' : 'gap-1'}`}
        >
          <Heading
            className={`${headingClass} ${text.caption.caption1.regular} ${color.text.selected}`}
          >
            {!cardPreview && (
              <span
                aria-hidden='true'
                className='size-[0.5625rem] shrink-0 rounded-full opacity-60'
                style={{
                  backgroundImage: `linear-gradient(180deg, ${vars.color.gradient.top}, ${vars.color.gradient.bottom})`,
                }}
              />
            )}
            {label}
          </Heading>
          <div className={itemsClass}>
            {prompts.map((prompt, index) => (
              <ActionButton
                key={prompt}
                size='s'
                variant='neutralOutline'
                width='fill'
                className={buttonClass}
                data-muted={
                  !cardPreview && (kind === 'file' || index > 0)
                    ? ''
                    : undefined
                }
                onClick={onSelect && (() => onSelect(prompt, kind))}
              >
                {prompt}
              </ActionButton>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
