'use client';

import { color, text } from '@bud-design/tokens';
import { useState } from 'react';
import type {
  FeedbackAnswer,
  FeedbackAnswers,
  FeedbackQuestion,
} from '@/api/feedback';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { useSubmitFeedback } from '@/hooks/useFeedback';
import { FeedbackCompletedFlow } from './FeedbackCompletedFlow';
import { FeedbackQuestionFields } from './FeedbackQuestionFields';

const EMPTY_ANSWER: FeedbackAnswer = { optionId: null, text: '' };

/** 보기를 골랐거나 내용을 입력했는지. 기타는 선택해야 답한 것으로 본다. */
function hasAnswer({ type }: FeedbackQuestion, answer: FeedbackAnswer) {
  return type === 'choice'
    ? answer.optionId !== null
    : answer.text.trim() !== '';
}

/** 질문에 하나라도 답하면 제출할 수 있다. */
export function FeedbackForm({ questions }: { questions: FeedbackQuestion[] }) {
  const [answers, setAnswers] = useState<FeedbackAnswers>({});
  const [isCompleted, setIsCompleted] = useState(false);
  const { mutate: submitFeedback, isPending, isError } = useSubmitFeedback();

  const getAnswer = (id: string) => answers[id] ?? EMPTY_ANSWER;

  return (
    <>
      <div className='flex flex-col gap-[3.75rem] md:gap-[6.25rem]'>
        {questions.map((question) => (
          <FeedbackQuestionFields
            key={question.id}
            question={question}
            answer={getAnswer(question.id)}
            onAnswerChange={(answer) =>
              setAnswers((prev) => ({ ...prev, [question.id]: answer }))
            }
          />
        ))}
      </div>
      <div className='mt-[3.75rem] flex flex-col gap-[0.75rem] md:mt-[5rem] md:items-center'>
        {isError && (
          <p
            role='alert'
            className={`text-center break-keep ${text.body.body2.regular} ${color.text.error}`}
          >
            피드백 제출에 실패했어요. 잠시 후 다시 시도해 주세요.
          </p>
        )}
        <div className='md:w-fit'>
          <ActionButton
            size='l'
            width='fill'
            disabled={
              !questions.some((question) =>
                hasAnswer(question, getAnswer(question.id)),
              )
            }
            loading={isPending}
            onClick={() =>
              submitFeedback(answers, { onSuccess: () => setIsCompleted(true) })
            }
          >
            제출하기
          </ActionButton>
        </div>
      </div>
      <FeedbackCompletedFlow open={isCompleted} onOpenChange={setIsCompleted} />
    </>
  );
}
