import { RecommendationPageView } from '@/features/recommendation/RecommendationPageView';
import { RecommendationMajorStep } from '@/features/recommendation/RecommendationMajorStep';

export default function MajorPage() {
  return (
    <RecommendationPageView
      screen={RecommendationMajorStep}
      nextStep='interest'
    />
  );
}
