import { RecommendationPageView } from '@/features/recommendation/RecommendationPageView';
import { RecommendationResult } from '@/features/recommendation/RecommendationResult';

export default function ResultPage() {
  return (
    <RecommendationPageView screen={RecommendationResult} showSharePreview />
  );
}
