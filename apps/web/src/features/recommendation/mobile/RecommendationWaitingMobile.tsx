'use client';

import { motion } from 'framer-motion';
import { Icon } from '@/components/ui/icon';
import { LoadingSpinnerIcon } from '@/components/icons';
import { text, vars } from '@folioo/bud-tokens';

export function RecommendationWaitingMobile() {
  return (
    <div className='flex min-h-[calc(100dvh-52px)] flex-col bg-white'>
      <div className='px-[1rem] pt-[0.75rem]'>
        {/* <RecommendationMobileProgressBar currentStep={3} /> */}
      </div>

      <div className='flex flex-1 flex-col items-center justify-center gap-[1.25rem] pb-[3.25rem]'>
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
  );
}
