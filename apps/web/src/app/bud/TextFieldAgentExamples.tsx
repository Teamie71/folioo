'use client';

import { useState } from 'react';
import { color, text } from '@bud-design/tokens';
import {
  AgentAttachment,
  AgentChatComposer,
  type AgentChatComposerProps,
  type AgentSubmission,
} from './AgentChatComposer';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';

type AgentPreviewProps = Pick<
  AgentChatComposerProps,
  'layout' | 'placeholder' | 'disabled' | 'className'
> & {
  generating?: boolean;
};

function AgentPreview({ generating = false, ...props }: AgentPreviewProps) {
  const [isGenerating, setGenerating] = useState(generating);
  const [lastSubmission, setLastSubmission] = useState<AgentSubmission>();

  return (
    <div className='flex min-w-0 flex-col gap-2'>
      <AgentChatComposer
        {...props}
        isGenerating={isGenerating}
        onSend={(submission) => setLastSubmission(submission)}
        onStop={() => setGenerating(false)}
      />
      {lastSubmission && (
        <div role='status' className='grid min-w-0 gap-2'>
          {lastSubmission.attachment && (
            <AgentAttachment file={lastSubmission.attachment} />
          )}
          {lastSubmission.text && (
            <p
              className={`wrap-anywhere whitespace-pre-wrap ${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              {lastSubmission.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function TextFieldAgentExamples() {
  return (
    <div className='flex flex-col gap-6'>
      <Grid title='경험 에이전트 · PC'>
        <Card title='기본'>
          <AgentPreview className='max-w-[22.5rem]' />
        </Card>
        <Card title='응답 생성 중 · 중지'>
          <AgentPreview className='max-w-[22.5rem]' generating />
        </Card>
        <Card title='리스트 뷰 · 질문하세요'>
          <AgentPreview
            className='max-w-[22.5rem]'
            layout='sheet'
            placeholder='질문하세요.'
          />
        </Card>
        <Card title='준비 중'>
          <AgentPreview
            className='max-w-[22.5rem]'
            layout='sheet'
            placeholder='placeholder'
            disabled
          />
        </Card>
        <Card title='맵 뷰 에이전트 확대' wide>
          <AgentPreview className='max-w-[53.75rem]' layout='wide' />
        </Card>
      </Grid>

      <Grid title='경험 에이전트 · 모바일'>
        <Card title='질문하세요'>
          <AgentPreview
            className='-mx-4 max-w-[22.5rem] sm:mx-0'
            layout='sheet'
          />
        </Card>
        <Card title='준비 중'>
          <AgentPreview
            className='-mx-4 max-w-[22.5rem] sm:mx-0'
            layout='sheet'
            placeholder='placeholder'
            disabled
          />
        </Card>
      </Grid>
    </div>
  );
}
