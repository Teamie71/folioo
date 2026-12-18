'use client';

import { useState } from 'react';
import { color, text } from '@bud-design/tokens';
import {
  TextField,
  type TextFieldAgentProps,
  type TextFieldAgentSubmission,
} from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';

type AgentPreviewProps = Pick<
  TextFieldAgentProps,
  'layout' | 'placeholder' | 'disabled' | 'className'
> & {
  generating?: boolean;
};

function AgentPreview({ generating = false, ...props }: AgentPreviewProps) {
  const [isGenerating, setGenerating] = useState(generating);
  const [lastSubmission, setLastSubmission] =
    useState<TextFieldAgentSubmission>();

  return (
    <div className='flex min-w-0 flex-col gap-2'>
      <TextField
        appearance='agent'
        {...props}
        isGenerating={isGenerating}
        onSend={(submission) => setLastSubmission(submission)}
        onStop={() => setGenerating(false)}
      />
      {lastSubmission && (
        <p
          role='status'
          className={`wrap-anywhere whitespace-pre-wrap ${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {[lastSubmission.text, lastSubmission.attachment?.name]
            .filter(Boolean)
            .join(' · ')}
        </p>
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
          <AgentPreview className='max-w-[20.5625rem]' layout='sheet' />
        </Card>
        <Card title='준비 중'>
          <AgentPreview
            className='max-w-[20.5625rem]'
            layout='sheet'
            placeholder='placeholder'
            disabled
          />
        </Card>
      </Grid>
    </div>
  );
}
