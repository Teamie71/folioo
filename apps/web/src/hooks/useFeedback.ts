'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { getFeedbackQuestions, submitFeedback } from '@/api/feedback';

export function useFeedbackQuestions() {
  return useQuery({
    queryKey: ['feedback', 'questions'],
    queryFn: getFeedbackQuestions,
  });
}

export function useSubmitFeedback() {
  return useMutation({ mutationFn: submitFeedback });
}
