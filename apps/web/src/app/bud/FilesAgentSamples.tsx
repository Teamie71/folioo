'use client';

import { color, radius, text, vars } from '@bud-design/tokens';
import { promptHover } from './FilesAgentSamples.css';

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
  onSelect,
}: {
  onSelect: (prompt: string, kind: 'text' | 'file') => void;
}) {
  return (
    <div className='grid w-full max-w-[22.5rem] gap-2'>
      {promptGroups.map(({ kind, label, prompts }) => (
        <div key={kind} className='grid gap-1'>
          <h4
            className={`flex items-center gap-[0.4375rem] ${text.caption.caption1.regular} ${color.text.selected}`}
          >
            <span
              aria-hidden='true'
              className='size-[0.5625rem] shrink-0 rounded-full opacity-60'
              style={{
                backgroundImage: `linear-gradient(180deg, ${vars.color.gradient.top}, ${vars.color.gradient.bottom})`,
              }}
            />
            {label}
          </h4>
          <div
            className={`ms-1 grid gap-2 border-s ps-[0.4375rem] ${color.border.divider}`}
          >
            {prompts.map((prompt, index) => (
              <button
                key={prompt}
                type='button'
                onClick={() => onSelect(prompt, kind)}
                className={`${text.caption.caption1.regular} ${radius.lg} ${color.border.divider} ${color.text.default} cursor-pointer border p-[0.625rem] text-left ${promptHover} ${kind === 'text' && index === 0 ? color.bg.default : color.bg.hover}`}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
