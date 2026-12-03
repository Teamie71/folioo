import { RecommendationPageView } from '@/features/recommendation/RecommendationPageView';
import { RecommendationLanding } from '@/features/recommendation/RecommendationLanding';

export default function RecommendationPage() {
  return (
    <RecommendationPageView screen={RecommendationLanding} nextStep='major' />
  );
}
