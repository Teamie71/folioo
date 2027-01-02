import { LoadingSpinnerIcon } from '@/components/bud/Icons';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { Icon } from '@/components/ui/icon';
import { text, vars } from '@bud-design/tokens';
import * as motion from 'framer-motion/client';
import { RecommendationTestHeader } from './RecommendationTestHeader';

export function RecommendationWaiting() {
  return (
    <ContentContainer className='flex min-h-[calc(100dvh-3.5rem)] flex-col pt-[0.75rem] md:block md:min-h-[100dvh] md:pt-[1.75rem]'>
      <div className='max-md:hidden'>
        <RecommendationTestHeader />
      </div>

      <div className='flex flex-1 flex-col items-center justify-center gap-[1.25rem] pb-[3.25rem] md:mt-[8.75rem] md:justify-start md:pb-0'>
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
