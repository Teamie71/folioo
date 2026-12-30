import { LoadingSpinnerIcon } from '@/components/bud/Icons';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { Icon } from '@/components/ui/icon';
import { text, vars } from '@bud-design/tokens';
import * as motion from 'framer-motion/client';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationWaiting({
  isMobile = false,
}: {
  isMobile?: boolean;
}) {
  return (
    <ContentContainer
      className={
        isMobile
          ? 'flex min-h-[calc(100dvh-52px)] flex-col pt-[0.75rem]'
          : 'min-h-[100dvh] pt-[1.75rem]'
      }
    >
      {!isMobile && <RecommendationTestHeader />}

      <div
        className={`flex flex-col items-center gap-[1.25rem] ${isMobile ? 'flex-1 justify-center pb-[3.25rem]' : 'mt-[8.75rem]'}`}
      >
        <motion.div
          animate={{ rotate: 720 }}
          transition={{ repeat: Infinity, duration: 2, ease: 'easeOut' }}
        >
          <Icon
            svg={<LoadingSpinnerIcon />}
            size={64}
            color={vars.color.icon.default}
          />
        </motion.div>
        <p className={text.body.body2.semibold}>맞춤 직무를 분석 중이에요.</p>
      </div>
    </ContentContainer>
  );
}
