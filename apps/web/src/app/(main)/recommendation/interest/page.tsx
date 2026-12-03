import { RecommendationPageView } from '@/features/recommendation/RecommendationPageView';
import { RecommendationInterestStep } from '@/features/recommendation/RecommendationInterestStep';

export default function InterestPage() {
  return (
    <RecommendationPageView
      screen={RecommendationInterestStep}
      nextStep='values'
    />
  );
}
