import { RecommendationPageView } from '@/features/recommendation/RecommendationPageView';
import { RecommendationValuesStep } from '@/features/recommendation/RecommendationValuesStep';

export default function ValuesPage() {
  return (
    <RecommendationPageView
      screen={RecommendationValuesStep}
      nextStep='waiting'
    />
  );
}
