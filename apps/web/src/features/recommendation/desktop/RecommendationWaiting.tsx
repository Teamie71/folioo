'use client';

import { RecommendationTestHeader } from '../shared/RecommendationTestHeader';
import { motion } from 'framer-motion';
import { text, vars } from '@folioo/bud-tokens';
import { Icon } from '@/components/ui/icon';
import { LoadingSpinnerIcon } from '@/components/icons';

export function RecommendationWaiting() {
  return (
    <div className='min-h-[100dvh] bg-white'>
      <div className='mx-auto w-[66rem] pt-[1.75rem]'>
        <RecommendationTestHeader />

        <div className='mt-[8.75rem] flex flex-col items-center gap-[1.25rem]'>
          <motion.div
            animate={{ rotate: 720 }}
            transition={{
              repeat: Infinity,
              duration: 2,
              ease: 'easeOut',
            }}
          >
            <Icon
              svg={<LoadingSpinnerIcon />}
              size={64}
              color={vars.color.icon.default}
            />
          </motion.div>
          <p className={text.body.body2.semibold}>맞춤 직무를 분석 중이에요.</p>
        </div>
      </div>
    </div>
  );
}
