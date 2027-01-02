import { mockResponse } from '@/lib/mockResponse';
import { mockFeedbackQuestions } from '@/mocks/feedback';

export type FeedbackQuestion = {
  id: string;
  title: string;
} & (
  | {
      type: 'choice';
      options: { id: string; label: string }[];
      /** 있으면 마지막에 직접 입력하는 '기타' 보기를 둔다. */
      otherPlaceholder?: string;
    }
  | { type: 'text'; placeholder: string }
);

export type FeedbackAnswer = {
  /** 고른 보기. 서술형은 항상 null이다. */
  optionId: string | null;
  /** 서술형 답변이나 기타에 입력한 내용. 다른 보기를 골라도 기타 내용은 남아 있다. */
  text: string;
};

/** 질문 id별 답변 */
export type FeedbackAnswers = Record<string, FeedbackAnswer>;

// TODO(api): 피드백 질문 조회 API를 연결하고, 응답을 FeedbackQuestion으로 바꿔 돌려준다.
export function getFeedbackQuestions(): Promise<FeedbackQuestion[]> {
  return mockResponse(mockFeedbackQuestions);
}

// TODO(api): 피드백 제출 API를 연결한다. 답한 질문만 보내고, 기타를 고르지 않았으면 기타 내용은 뺀다.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function submitFeedback(answers: FeedbackAnswers): Promise<void> {
  await mockResponse(null);
}
