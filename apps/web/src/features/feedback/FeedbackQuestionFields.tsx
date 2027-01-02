'use client';

import { text } from '@bud-design/tokens';
import { useId } from 'react';
import type { FeedbackAnswer, FeedbackQuestion } from '@/api/feedback';
import { RadioGroup } from '@/components/bud/Select/RadioGroup';
import { TextField } from '@/components/bud/TextField/TextField';

const OTHER_OPTION = 'other';

const TITLE = `break-keep md:text-(length:--bud-typography-header-h5-size)/(--bud-typography-header-h5-line-height) ${text.body.body2.bold}`;

// 보기 행은 위아래 4px 여백을 포함한다. 여백을 빼면 제목과 28px(모바일 20px), 보기 사이는 24px이다.
const OPTIONS =
  'mt-[0.25rem] -mb-[0.25rem] gap-[1rem] break-keep md:mt-[0.75rem] md:px-[1.25rem]';
// 마지막 행인 기타는 남은 폭을 입력칸으로 채운다.
const OTHER_ROW =
  '[&>label:last-child]:w-[calc(100%+0.5rem)] [&>label:last-child>span:last-child]:min-w-0 [&>label:last-child>span:last-child]:flex-1';

/** 질문 하나와 답변. 객관식은 하나만 고르고, 고른 보기를 다시 누르면 선택이 풀린다. */
export function FeedbackQuestionFields({
  question,
  answer,
  onAnswerChange,
}: {
  question: FeedbackQuestion;
  answer: FeedbackAnswer;
  onAnswerChange: (answer: FeedbackAnswer) => void;
}) {
  const titleId = useId();

  if (question.type === 'text') {
    return (
      <div>
        <h2 id={titleId} className={TITLE}>
          {question.title}
        </h2>
        <TextField
          className='mt-[1.25rem] md:mx-[1.25rem] md:mt-[1.75rem]'
          showLabel={false}
          aria-labelledby={titleId}
          placeholder={question.placeholder}
          maxLength={500}
          value={answer.text}
          onChange={(event) =>
            onAnswerChange({ optionId: null, text: event.target.value })
          }
        />
      </div>
    );
  }

  const options = question.options.map(({ id, label }) => ({
    value: id,
    label: <>{label}</>,
  }));
  if (question.otherPlaceholder) {
    options.push({
      value: OTHER_OPTION,
      label: (
        <span className='flex gap-[0.75rem]'>
          <span className='shrink-0'>기타:</span>
          {/* 입력칸을 누르거나 입력하면 기타가 선택된다. */}
          <TextField
            appearance='line'
            className='flex-1'
            aria-label='기타 내용'
            placeholder={question.otherPlaceholder}
            maxLength={200}
            value={answer.text}
            onClick={() =>
              onAnswerChange({ ...answer, optionId: OTHER_OPTION })
            }
            onChange={(event) =>
              onAnswerChange({
                optionId: OTHER_OPTION,
                text: event.target.value,
              })
            }
          />
        </span>
      ),
    });
  }

  // RadioGroup은 고른 보기를 다시 눌러도 그대로라서, 선택 해제는 여기서 한다.
  const isSelectedOption = (target: EventTarget) =>
    target instanceof HTMLInputElement &&
    target.type === 'radio' &&
    target.value === answer.optionId;
  const clearOption = () => onAnswerChange({ ...answer, optionId: null });

  return (
    <div
      onClick={(event) => {
        if (isSelectedOption(event.target)) clearOption();
      }}
      // 고른 보기에서는 스페이스 키가 클릭으로 이어지지 않는다.
      onKeyUp={(event) => {
        if (event.key === ' ' && isSelectedOption(event.target)) {
          event.preventDefault();
          clearOption();
        }
      }}
    >
      <RadioGroup
        name={question.id}
        label={<h2 className={`inline ${TITLE}`}>{question.title}</h2>}
        options={options}
        // 기타 입력칸은 시안에서 1번 500px, 3번 580px이다.
        optionsClassName={`${OPTIONS} ${
          question.otherPlaceholder
            ? `${OTHER_ROW} ${question.id === 'q1' ? '[&>label:last-child]:max-w-[36.5rem]' : '[&>label:last-child]:max-w-[41.5rem]'}`
            : ''
        }`}
        value={answer.optionId}
        onValueChange={(optionId) => onAnswerChange({ ...answer, optionId })}
      />
    </div>
  );
}
