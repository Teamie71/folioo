import { RecommendationPageView } from '@/features/recommendation/RecommendationPageView';
import { RecommendationWaiting } from '@/features/recommendation/RecommendationWaiting';

export default function WaitingPage() {
  return (
    <RecommendationPageView screen={RecommendationWaiting} nextStep='result' />
  );
}
