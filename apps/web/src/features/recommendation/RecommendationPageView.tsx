import type { ComponentType } from 'react';
import {
  RecommendationPreview,
  type RecommendationPreviewProps,
} from './RecommendationPreview';

type RecommendationScreenProps = {
  isMobile?: boolean;
  isShare?: boolean;
};

type RecommendationPageViewProps = {
  screen: ComponentType<RecommendationScreenProps>;
  nextStep?: RecommendationPreviewProps['nextStep'];
  showSharePreview?: boolean;
};

export function RecommendationPageView({
  screen: Screen,
  nextStep,
  showSharePreview = false,
}: RecommendationPageViewProps) {
  if (process.env.NODE_ENV !== 'development') {
    return <Screen />;
  }

  return (
    <RecommendationPreview
      desktop={<Screen />}
      mobile={<Screen isMobile />}
      nextStep={nextStep}
      shared={
        showSharePreview
          ? {
              desktop: <Screen isShare />,
              mobile: <Screen isMobile isShare />,
            }
          : undefined
      }
    />
  );
}
